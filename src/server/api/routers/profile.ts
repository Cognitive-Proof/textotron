import { TRPCError } from "@trpc/server";
import { z } from "zod";

import { profileInputSchema } from "~/lib/profile";
import { createTRPCRouter, protectedProcedure } from "~/server/api/trpc";
import { db } from "~/server/db";
import { verifiedGitHubIdentity } from "~/server/github-identity";

const idInput = z.object({ id: z.string() });

async function ownProfile(id: string, userId: string) {
	const profile = await db.profile.findFirst({ where: { id, userId } });
	if (!profile) throw new TRPCError({ code: "NOT_FOUND" });
	return profile;
}

export const profileRouter = createTRPCRouter({
	list: protectedProcedure.query(({ ctx }) =>
		db.profile.findMany({
			where: { userId: ctx.session.user.id },
			orderBy: { createdAt: "asc" },
		}),
	),

	/** The GitHub account texts are signed with, confirmed with GitHub now. */
	githubIdentity: protectedProcedure.query(({ ctx }) =>
		verifiedGitHubIdentity(ctx.session.user.id),
	),

	byId: protectedProcedure
		.input(idInput)
		.query(({ ctx, input }) => ownProfile(input.id, ctx.session.user.id)),

	create: protectedProcedure
		.input(profileInputSchema)
		.mutation(({ ctx, input }) =>
			db.profile.create({ data: { ...input, userId: ctx.session.user.id } }),
		),

	update: protectedProcedure
		.input(idInput.extend({ profile: profileInputSchema }))
		.mutation(async ({ ctx, input }) => {
			await ownProfile(input.id, ctx.session.user.id);
			return db.profile.update({
				where: { id: input.id },
				data: input.profile,
			});
		}),

	delete: protectedProcedure.input(idInput).mutation(async ({ ctx, input }) => {
		await ownProfile(input.id, ctx.session.user.id);
		await db.profile.delete({ where: { id: input.id } });
	}),
});
