import { TRPCError } from "@trpc/server";
import { z } from "zod";

import { createTRPCRouter, publicProcedure } from "~/server/api/trpc";
import {
	SigningServiceError,
	verifySkill,
	verifyText,
} from "~/server/signing-service";

export const verifyRouter = createTRPCRouter({
	/** Finds the signed sources quoted in pasted text and checks each one. */
	text: publicProcedure
		.input(
			z.object({
				text: z
					.string()
					.min(1)
					.max(1024 * 1024),
			}),
		)
		.mutation(async ({ input }) => {
			try {
				return await verifyText(input.text);
			} catch (error) {
				console.error("[verify] signing service failed", error);
				throw new TRPCError({
					code: "INTERNAL_SERVER_ERROR",
					message:
						"Verification is unavailable right now. Try again in a moment.",
				});
			}
		}),

	/** Checks a signed skill's SKILL.md and its other files. */
	skill: publicProcedure
		.input(
			z.object({
				skillMd: z
					.string()
					.min(1)
					.max(1024 * 1024),
				files: z
					.array(
						z.object({
							path: z.string().min(1).max(512),
							contentBase64: z.string().max(8 * 1024 * 1024),
						}),
					)
					.max(200),
			}),
		)
		.mutation(async ({ input }) => {
			try {
				return await verifySkill(input);
			} catch (error) {
				// A bad path or an oversized skill: the service says what's wrong.
				if (
					error instanceof SigningServiceError &&
					(error.status === 400 || error.status === 413)
				) {
					throw new TRPCError({ code: "BAD_REQUEST", message: error.message });
				}
				console.error("[verify] signing service failed", error);
				throw new TRPCError({
					code: "INTERNAL_SERVER_ERROR",
					message:
						"Verification is unavailable right now. Try again in a moment.",
				});
			}
		}),
});
