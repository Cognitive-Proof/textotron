import { TRPCError } from "@trpc/server";
import { z } from "zod";

import { createTRPCRouter, publicProcedure } from "~/server/api/trpc";
import { verifyText } from "~/server/signing-service";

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
});
