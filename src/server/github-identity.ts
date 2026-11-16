import "server-only";

import { db } from "~/server/db";

export interface GitHubIdentity {
	login: string;
	/** The account's profile page, e.g. https://github.com/octocat. */
	url: string;
	/** When GitHub confirmed the account, as an ISO date. */
	verifiedAt: string;
}

/**
 * The GitHub account a user signed in with, confirmed with GitHub now.
 *
 * Signing in with GitHub proves the user controls the account. This asks
 * GitHub again with the OAuth token from that sign-in, so the identity in a
 * credential is current: a revoked token, or a token for a different
 * account, gives `null`. Users who signed in with email have no GitHub
 * identity.
 */
export async function verifiedGitHubIdentity(
	userId: string,
): Promise<GitHubIdentity | null> {
	const account = await db.account.findFirst({
		where: { userId, providerId: "github" },
		orderBy: { updatedAt: "desc" },
	});
	if (!account?.accessToken) return null;

	const response = await fetch("https://api.github.com/user", {
		headers: {
			accept: "application/vnd.github+json",
			authorization: `Bearer ${account.accessToken}`,
			"user-agent": "Textotron",
			"x-github-api-version": "2022-11-28",
		},
		cache: "no-store",
	});
	if (!response.ok) {
		if (response.status !== 401) {
			console.warn(`[github] /user returned ${response.status}`);
		}
		return null;
	}

	const user = (await response.json()) as {
		id: number;
		login: string;
		html_url: string;
	};
	// better-auth stores the GitHub user id as the account id.
	if (String(user.id) !== account.accountId) return null;

	return {
		login: user.login,
		url: user.html_url,
		verifiedAt: new Date().toISOString(),
	};
}
