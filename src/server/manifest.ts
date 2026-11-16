import "server-only";

import type { Document, Profile } from "@prisma/client";

import { env } from "~/env";
import type {
	CawgVerifiedIdentity,
	SignRequest,
} from "~/server/signing-service";

const APP_ID = "https://github.com/Cognitive-Proof/textotron";

/**
 * Builds the signing request for a document: the C2PA actions, the profile's
 * training and data mining preferences, its ingredients, and (when the
 * profile declares identities) a CAWG identity assertion.
 */
export function buildSignRequest(
	document: Document,
	profile: Profile | null,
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
	if (profile && profile.verifiedIdentities.length > 0) {
		request.identity = {
			verifiedIdentities: cawgIdentities(profile, new Date().toISOString()),
			roles: profile.defaultRoles,
		};
	}
	return request;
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

/**
 * Maps a profile's declared identities to CAWG verifiedIdentities.
 *
 * `name` is the author: the profile's display name, or for document
 * verification the legal name on the document. The account goes in
 * username, uri or address, and a social account's profile URL in uri.
 *
 * In ICA, `provider` is whoever verified the identity, not the platform it
 * lives on. Textotron doesn't verify what authors type into their profile,
 * so the provider always says so.
 */
export function cawgIdentities(
	profile: Pick<Profile, "displayName" | "verifiedIdentities">,
	verifiedAt: string,
): CawgVerifiedIdentity[] {
	const provider = {
		id: env.BETTER_AUTH_URL ?? APP_ID,
		name: "Textotron (self-attested, not independently verified)",
	};
	return profile.verifiedIdentities.map((entry) => {
		const base = {
			type: entry.type,
			name: profile.displayName,
			verifiedAt,
			provider,
		};
		switch (entry.type) {
			case "cawg.web_site":
			case "cawg.affiliation":
				return { ...base, uri: entry.value };
			case "cawg.social_media":
				return entry.provider
					? { ...base, username: entry.value, uri: entry.provider }
					: { ...base, username: entry.value };
			case "cawg.crypto_wallet":
				return { ...base, address: entry.value };
			default:
				return { ...base, name: entry.value };
		}
	});
}
