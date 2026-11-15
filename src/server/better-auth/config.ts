import { betterAuth } from "better-auth";
import { prismaAdapter } from "better-auth/adapters/prisma";

import { env } from "~/env";
import { db } from "~/server/db";

export const auth = betterAuth({
	baseURL: env.BETTER_AUTH_URL,
	trustedOrigins: env.BETTER_AUTH_URL ? [env.BETTER_AUTH_URL] : undefined,
	database: prismaAdapter(db, {
		provider: "mongodb",
		// Firestore's MongoDB-compatible API doesn't support multi-document
		// transactions the way a replica set does.
		transaction: false,
	}),
	emailAndPassword: {
		enabled: true,
	},
	socialProviders:
		env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET
			? {
					google: {
						clientId: env.GOOGLE_CLIENT_ID,
						clientSecret: env.GOOGLE_CLIENT_SECRET,
					},
				}
			: {},
});

export type Session = typeof auth.$Infer.Session;

/** Whether Google sign-in is configured, for the sign-in page. */
export const googleSignInEnabled = Boolean(
	env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET,
);
