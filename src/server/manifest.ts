import "server-only";

import type { Document, Profile } from "@prisma/client";
import { normalizeSkillMd, parseSkillMd } from "~/lib/document";
import type { GitHubIdentity } from "~/server/github-identity";
import type {
	CawgVerifiedIdentity,
	SignRequest,
	SkillSignRequest,
} from "~/server/signing-service";

/** Who is signing, for the CAWG identity assertion. */
export interface Signer {
	/** The profile's display name, or the account name without a profile. */
	name: string;
	/** The GitHub account they signed in with, confirmed at signing time. */
	github: GitHubIdentity | null;
}

/**
 * Builds the signing request for a document: the C2PA actions, the profile's
 * training and data mining preferences, its ingredients, and (when the
 * signer has a verified GitHub account) a CAWG identity assertion.
 */
export function buildSignRequest(
	document: Document,
	profile: Profile | null,
	signer: Signer,
): SignRequest {
	const assertions: SignRequest["manifest"]["assertions"] = [
		{ label: "c2pa.actions.v2", data: { actions: buildActions(document) } },
	];
	if (profile) {
		assertions.push({
			label: "cawg.training-mining",
			data: { entries: trainingEntries(profile) },
		});
	}

	const request: SignRequest = {
		text: document.source,
		format: document.format === "text" ? "text" : "markdown",
		// Verifying excerpts and using this text as an ingredient both need
		// the original.
		storeOriginal: true,
		manifest: {
			title: document.title || "Untitled",
			// Shown as the generator in C2PA viewers. Without it the signing
			// service names itself.
			claim_generator_info: [{ name: "Textotron" }],
			assertions,
		},
		ingredients: document.ingredients.map((i) => ({
			manifestId: i.manifestId,
			relationship:
				i.relationship as SignRequest["ingredients"][number]["relationship"],
			title: i.title,
		})),
	};
	if (signer.github) {
		request.identity = {
			verifiedIdentities: [githubIdentity(signer.name, signer.github)],
			roles: profile?.defaultRoles ?? ["cawg.creator"],
		};
	}
	return request;
}

/**
 * Builds the request to sign an Agent Skill: SKILL.md (the document's
 * source) and its other files, with the same actions, training preferences
 * and identity as a text. Skills take no ingredients.
 */
export function buildSkillSignRequest(
	document: Document,
	profile: Profile | null,
	signer: Signer,
): SkillSignRequest {
	const name = parseSkillMd(document.source).fields.name;
	const assertions: SignRequest["manifest"]["assertions"] = [
		{
			label: "c2pa.actions.v2",
			data: {
				actions: [
					{
						action: "c2pa.created",
						softwareAgent: { name: "Textotron" },
						digitalSourceType: document.digitalSourceType,
					},
				],
			},
		},
	];
	if (profile) {
		assertions.push({
			label: "cawg.training-mining",
			data: { entries: trainingEntries(profile) },
		});
	}

	const request: SkillSignRequest = {
		skillMd: normalizeSkillMd(document.source),
		files: document.files.map((f) => ({ path: f.path, content: f.content })),
		manifest: {
			title: name || document.title || "Untitled skill",
			claim_generator_info: [{ name: "Textotron" }],
			assertions,
		},
	};
	if (signer.github) {
		request.identity = {
			verifiedIdentities: [githubIdentity(signer.name, signer.github)],
			roles: profile?.defaultRoles ?? ["cawg.creator"],
		};
	}
	return request;
}

/**
 * The signer's GitHub account as a CAWG verified identity. `name` is the
 * author; the account is the username and profile URL. GitHub is the
 * provider: signing in with it proved control of the account, and Textotron
 * confirmed the account with GitHub when signing.
 */
export function githubIdentity(
	name: string,
	github: GitHubIdentity,
): CawgVerifiedIdentity {
	return {
		type: "cawg.social_media",
		name,
		username: github.login,
		uri: github.url,
		verifiedAt: github.verifiedAt,
		provider: { id: "https://github.com", name: "GitHub" },
	};
}

/**
 * C2PA requires opened and placed actions to name their ingredients; the
 * signing service labels each ingredient with its manifest id.
 */
function buildActions(document: Document): Record<string, unknown>[] {
	const softwareAgent = { name: "Textotron" };
	const parent = document.ingredients.find(
		(i) => i.relationship === "parentOf",
	);
	const quoted = document.ingredients
		.filter((i) => i.relationship === "componentOf")
		.map((i) => i.manifestId);

	const actions: Record<string, unknown>[] = parent
		? [
				{
					action: "c2pa.opened",
					softwareAgent,
					parameters: { ingredientIds: [parent.manifestId] },
				},
				{
					action: "c2pa.edited",
					softwareAgent,
					digitalSourceType: document.digitalSourceType,
				},
			]
		: [
				{
					action: "c2pa.created",
					softwareAgent,
					digitalSourceType: document.digitalSourceType,
				},
			];
	if (quoted.length > 0) {
		actions.push({
			action: "c2pa.placed",
			softwareAgent,
			parameters: { ingredientIds: quoted },
		});
	}
	return actions;
}

function trainingEntries(
	profile: Profile,
): Record<string, { use: string; constraint_info?: string }> {
	return Object.fromEntries(
		profile.training.map((t) => [
			t.category,
			t.constraintInfo
				? { use: t.use, constraint_info: t.constraintInfo }
				: { use: t.use },
		]),
	);
}
