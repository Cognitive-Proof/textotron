import { TRPCError } from "@trpc/server";
import { z } from "zod";

import {
	DEFAULT_DIGITAL_SOURCE_TYPE,
	DOCUMENT_KINDS,
	documentInputSchema,
	MIN_SIGNABLE_CHARS,
	parseSkillMd,
	SKILL_TEMPLATE,
	skillMdProblem,
	unsignSkillMd,
} from "~/lib/document";
import {
	createTRPCRouter,
	protectedProcedure,
	publicProcedure,
} from "~/server/api/trpc";
import { db } from "~/server/db";
import { verifiedGitHubIdentity } from "~/server/github-identity";
import { buildSignRequest, buildSkillSignRequest } from "~/server/manifest";
import {
	SigningServiceError,
	signSkill,
	signText,
} from "~/server/signing-service";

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
				kind: true,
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

	create: protectedProcedure
		.input(
			z.object({ kind: z.enum(DOCUMENT_KINDS).default("text") }).optional(),
		)
		.mutation(async ({ ctx, input }) => {
			const kind = input?.kind ?? "text";
			const profile = await db.profile.findFirst({
				where: { userId: ctx.session.user.id },
				orderBy: { createdAt: "asc" },
			});
			return db.document.create({
				data: {
					userId: ctx.session.user.id,
					profileId: profile?.id ?? null,
					kind,
					title: "",
					format: "markdown",
					source: kind === "skill" ? SKILL_TEMPLATE : "",
					digitalSourceType: DEFAULT_DIGITAL_SOURCE_TYPE,
					ingredients: [],
					files: [],
					quotes: [],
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
			const isSkill = signed.kind === "skill";
			return db.document.create({
				data: {
					userId: signed.userId,
					profileId: signed.profileId,
					kind: signed.kind,
					title: signed.title,
					format: signed.format,
					// A skill is signed again from scratch, without the lines
					// signing added.
					source: isSkill
						? unsignSkillMd(signed.signedText)
						: signed.signedText,
					digitalSourceType: signed.digitalSourceType,
					// Skills take no ingredients.
					ingredients: isSkill
						? []
						: [
								{
									manifestId: signed.manifestId,
									title: signed.title || "Earlier version",
									relationship: "parentOf",
								},
							],
					files: signed.files,
					// The signed text is watermarked again, so earlier quotes no longer
					// line up with it.
					quotes: [],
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
		const isSkill = document.kind === "skill";
		const skillProblem = isSkill ? skillMdProblem(document.source) : null;
		if (skillProblem) {
			throw new TRPCError({ code: "BAD_REQUEST", message: skillProblem });
		}
		if (!isSkill && [...document.source].length < MIN_SIGNABLE_CHARS) {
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

		let signed: {
			signedText: string;
			manifestId: string;
			manifestUrl: string;
			originalUrl: string | null;
			watermarkValue: string | null;
			directoryDigest: string | null;
		};
		try {
			if (isSkill) {
				const skill = await signSkill(
					buildSkillSignRequest(document, profile, signer),
				);
				signed = {
					signedText: skill.skillMd,
					manifestId: skill.manifestId,
					manifestUrl: skill.manifestUrl,
					originalUrl: null,
					watermarkValue: null,
					directoryDigest: skill.directoryDigest,
				};
			} else {
				const text = await signText(
					buildSignRequest(document, profile, signer),
				);
				signed = {
					signedText: text.signedText,
					manifestId: text.manifestId,
					manifestUrl: text.manifestUrl,
					originalUrl: text.originalUrl ?? null,
					watermarkValue: text.watermarkValue,
					directoryDigest: null,
				};
			}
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
				...signed,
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
			const isSkill = document?.kind === "skill";
			if (!document?.signedText || (!isSkill && !document.watermarkValue)) {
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
				kind: isSkill ? ("skill" as const) : ("text" as const),
				skill: isSkill
					? {
							name: parseSkillMd(document.signedText).fields.name ?? "skill",
							description:
								parseSkillMd(document.signedText).fields.description ?? "",
							directoryDigest: document.directoryDigest,
							files: document.files,
						}
					: null,
			};
		}),
});
