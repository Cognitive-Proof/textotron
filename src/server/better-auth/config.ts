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
	// GitHub is the sign-in method: it also provides the verified CAWG
	// identity. Email and password exists only for local development, where
	// the GitHub OAuth App's production callback can't reach.
	emailAndPassword: {
		enabled: env.PASSWORD_SIGN_IN,
	},
	socialProviders: {
		...(env.GITHUB_CLIENT_ID && env.GITHUB_CLIENT_SECRET
			? {
					github: {
						clientId: env.GITHUB_CLIENT_ID,
						clientSecret: env.GITHUB_CLIENT_SECRET,
					},
				}
			: {}),
		...(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET
			? {
					google: {
						clientId: env.GOOGLE_CLIENT_ID,
						clientSecret: env.GOOGLE_CLIENT_SECRET,
					},
				}
			: {}),
	},
});

export type Session = typeof auth.$Infer.Session;

export type SocialProvider = "github" | "google";

export const passwordSignInEnabled = env.PASSWORD_SIGN_IN;

/** The configured social sign-in providers, in the order the sign-in page shows them. */
export const socialProviders: SocialProvider[] = [
	...(env.GITHUB_CLIENT_ID && env.GITHUB_CLIENT_SECRET
		? (["github"] as const)
		: []),
	...(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET
		? (["google"] as const)
		: []),
];
