import { createEnv } from "@t3-oss/env-nextjs";
import { z } from "zod";

export const env = createEnv({
	/**
	 * Specify your server-side environment variables schema here. This way you can ensure the app
	 * isn't built with invalid env vars.
	 */
	server: {
		BETTER_AUTH_SECRET:
			process.env.NODE_ENV === "production"
				? z.string()
				: z.string().optional(),
		// The public URL better-auth is served at — its baseURL and
		// trustedOrigins. Required in production, where the request Host is
		// the internal Cloud Run hostname rather than the public domain.
		BETTER_AUTH_URL:
			process.env.NODE_ENV === "production"
				? z.string()
				: z.string().optional(),
		// Social sign-in, each offered only when its pair is set. GitHub is the
		// sign-in method in production.
		GITHUB_CLIENT_ID: z.string().optional(),
		GITHUB_CLIENT_SECRET: z.string().optional(),
		GOOGLE_CLIENT_ID: z.string().optional(),
		GOOGLE_CLIENT_SECRET: z.string().optional(),
		// "true" turns on email and password sign-in, for local development
		// where GitHub's callback can't reach. Off in production.
		PASSWORD_SIGN_IN: z.stringbool().default(false),
		// MongoDB (Firestore's MongoDB-compatible API in production) used by
		// Prisma for accounts, profiles and documents.
		DATABASE_URL: z.string(),
		// The c2pa-signing-service (Rust) that signs and verifies text.
		SIGNING_SERVICE_URL: z.string(),
		// "google": call it with a Google ID token audienced to its URL, as
		// Cloud Run IAM requires. "none": no token, for a local service.
		SIGNING_SERVICE_AUTH: z.enum(["google", "none"]).default("google"),
		NODE_ENV: z
			.enum(["development", "test", "production"])
			.default("development"),
	},

	/**
	 * Specify your client-side environment variables schema here. This way you can ensure the app
	 * isn't built with invalid env vars. To expose them to the client, prefix them with
	 * `NEXT_PUBLIC_`.
	 */
	client: {},

	/**
	 * You can't destruct `process.env` as a regular object in the Next.js edge runtimes (e.g.
	 * middlewares) or client-side so we need to destruct manually.
	 */
	runtimeEnv: {
		BETTER_AUTH_SECRET: process.env.BETTER_AUTH_SECRET,
		BETTER_AUTH_URL: process.env.BETTER_AUTH_URL,
		GITHUB_CLIENT_ID: process.env.GITHUB_CLIENT_ID,
		GITHUB_CLIENT_SECRET: process.env.GITHUB_CLIENT_SECRET,
		GOOGLE_CLIENT_ID: process.env.GOOGLE_CLIENT_ID,
		GOOGLE_CLIENT_SECRET: process.env.GOOGLE_CLIENT_SECRET,
		PASSWORD_SIGN_IN: process.env.PASSWORD_SIGN_IN,
		DATABASE_URL: process.env.DATABASE_URL,
		SIGNING_SERVICE_URL: process.env.SIGNING_SERVICE_URL,
		SIGNING_SERVICE_AUTH: process.env.SIGNING_SERVICE_AUTH,
		NODE_ENV: process.env.NODE_ENV,
	},
	/**
	 * Run `build` or `dev` with `SKIP_ENV_VALIDATION` to skip env validation. This is especially
	 * useful for Docker builds.
	 */
	skipValidation: !!process.env.SKIP_ENV_VALIDATION,
	/**
	 * Makes it so that empty strings are treated as undefined. `SOME_VAR: z.string()` and
	 * `SOME_VAR=''` will throw an error.
	 */
	emptyStringAsUndefined: true,
});
