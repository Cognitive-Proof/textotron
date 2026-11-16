import { TRPCError } from "@trpc/server";
import { z } from "zod";

import {
	DEFAULT_DIGITAL_SOURCE_TYPE,
	documentInputSchema,
	MIN_SIGNABLE_CHARS,
} from "~/lib/document";
import {
	createTRPCRouter,
	protectedProcedure,
	publicProcedure,
} from "~/server/api/trpc";
import { db } from "~/server/db";
import { verifiedGitHubIdentity } from "~/server/github-identity";
import { buildSignRequest } from "~/server/manifest";
import { SigningServiceError, signText } from "~/server/signing-service";

const idInput = z.object({ id: z.string() });

async function ownDocument(id: string, userId: string) {
	const document = await db.document.findFirst({ where: { id, userId } });
	if (!document) throw new TRPCError({ code: "NOT_FOUND" });
	return document;
}

async function ownDraft(id: string, userId: string) {
	const document = await ownDocument(id, userId);
	if (document.manifestId) {
		throw new TRPCError({
			code: "BAD_REQUEST",
			message: "This text is signed. Start a new version to change it.",
		});
	}
	return document;
}

async function checkProfile(profileId: string | null, userId: string) {
	if (!profileId) return;
	const profile = await db.profile.findFirst({
		where: { id: profileId, userId },
	});
	if (!profile) {
		throw new TRPCError({ code: "BAD_REQUEST", message: "Unknown profile" });
	}
}

export const documentRouter = createTRPCRouter({
	list: protectedProcedure.query(({ ctx }) =>
		db.document.findMany({
			where: { userId: ctx.session.user.id },
			orderBy: { updatedAt: "desc" },
			select: {
				id: true,
				title: true,
				manifestId: true,
				signedAt: true,
				updatedAt: true,
			},
		}),
	),

	byId: protectedProcedure
		.input(idInput)
		.query(({ ctx, input }) => ownDocument(input.id, ctx.session.user.id)),

	create: protectedProcedure.mutation(async ({ ctx }) => {
		const profile = await db.profile.findFirst({
			where: { userId: ctx.session.user.id },
			orderBy: { createdAt: "asc" },
		});
		return db.document.create({
			data: {
				userId: ctx.session.user.id,
				profileId: profile?.id ?? null,
				title: "",
				format: "markdown",
				source: "",
				digitalSourceType: DEFAULT_DIGITAL_SOURCE_TYPE,
				ingredients: [],
			},
			select: { id: true },
		});
	}),

	/** Starts a draft from a signed text, with it as the parent ingredient. */
	newVersion: protectedProcedure
		.input(idInput)
		.mutation(async ({ ctx, input }) => {
			const signed = await ownDocument(input.id, ctx.session.user.id);
			if (!signed.manifestId || signed.signedText === null) {
				throw new TRPCError({
					code: "BAD_REQUEST",
					message: "Only a signed text can have a new version.",
				});
			}
			return db.document.create({
				data: {
					userId: signed.userId,
					profileId: signed.profileId,
					title: signed.title,
					format: signed.format,
					source: signed.signedText,
					digitalSourceType: signed.digitalSourceType,
					ingredients: [
						{
							manifestId: signed.manifestId,
							title: signed.title || "Earlier version",
							relationship: "parentOf",
						},
					],
				},
				select: { id: true },
			});
		}),

	update: protectedProcedure
		.input(idInput.extend({ document: documentInputSchema }))
		.mutation(async ({ ctx, input }) => {
			await ownDraft(input.id, ctx.session.user.id);
			await checkProfile(input.document.profileId, ctx.session.user.id);
			return db.document.update({
				where: { id: input.id },
				data: input.document,
				select: { id: true, updatedAt: true },
			});
		}),

	delete: protectedProcedure.input(idInput).mutation(async ({ ctx, input }) => {
		await ownDraft(input.id, ctx.session.user.id);
		await db.document.delete({ where: { id: input.id } });
	}),

	/** Signs a saved draft and locks it. */
	sign: protectedProcedure.input(idInput).mutation(async ({ ctx, input }) => {
		const document = await ownDraft(input.id, ctx.session.user.id);
		if ([...document.source].length < MIN_SIGNABLE_CHARS) {
			throw new TRPCError({
				code: "BAD_REQUEST",
				message: `Write at least ${MIN_SIGNABLE_CHARS} characters so the text can carry a watermark.`,
			});
		}
		const profile = document.profileId
			? await db.profile.findFirst({
					where: { id: document.profileId, userId: ctx.session.user.id },
				})
			: null;
		const signer = {
			name: profile?.displayName ?? ctx.session.user.name,
			github: await verifiedGitHubIdentity(ctx.session.user.id),
		};

		let signed: Awaited<ReturnType<typeof signText>>;
		try {
			signed = await signText(buildSignRequest(document, profile, signer));
		} catch (error) {
			if (
				error instanceof SigningServiceError &&
				error.status >= 400 &&
				error.status < 500
			) {
				throw new TRPCError({ code: "BAD_REQUEST", message: error.message });
			}
			console.error("[sign] signing service failed", error);
			throw new TRPCError({
				code: "INTERNAL_SERVER_ERROR",
				message: "The signing service failed. Try again in a moment.",
			});
		}

		return db.document.update({
			where: { id: document.id },
			data: {
				signedText: signed.signedText,
				manifestId: signed.manifestId,
				manifestUrl: signed.manifestUrl,
				originalUrl: signed.originalUrl ?? null,
				watermarkValue: signed.watermarkValue,
				signedAt: new Date(),
			},
			select: { id: true, manifestId: true },
		});
	}),

	/** A signed text, for its public page. */
	published: publicProcedure
		.input(z.object({ manifestId: z.string() }))
		.query(async ({ input }) => {
			const document = await db.document.findFirst({
				where: { manifestId: input.manifestId, signedAt: { not: null } },
			});
			if (!document?.signedText || !document.watermarkValue) {
				throw new TRPCError({ code: "NOT_FOUND" });
			}
			const profile = document.profileId
				? await db.profile.findUnique({ where: { id: document.profileId } })
				: null;
			return {
				title: document.title,
				format: document.format,
				signedText: document.signedText,
				watermarkValue: document.watermarkValue,
				manifestId: input.manifestId,
				manifestUrl: document.manifestUrl,
				originalUrl: document.originalUrl,
				signedAt: document.signedAt,
				author: profile?.displayName ?? null,
				ingredients: document.ingredients,
			};
		}),
});
