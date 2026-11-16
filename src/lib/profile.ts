import { z } from "zod";

/** CAWG Identity Assertion 1.3 — verifiedIdentities[].type */
export const VERIFIED_IDENTITY_TYPES = [
	"cawg.web_site",
	"cawg.social_media",
	"cawg.affiliation",
	"cawg.crypto_wallet",
	"cawg.document_verification",
] as const;
export type VerifiedIdentityType = (typeof VERIFIED_IDENTITY_TYPES)[number];

export const VERIFIED_IDENTITY_LABELS: Record<VerifiedIdentityType, string> = {
	"cawg.web_site": "Website",
	"cawg.social_media": "Social media",
	"cawg.affiliation": "Affiliation",
	"cawg.crypto_wallet": "Crypto wallet",
	"cawg.document_verification": "Document verification",
};

/**
 * What a declared identity's fields mean for each type. `value` is the
 * account itself; `provider` is a second, optional field, or `null` when the
 * type has none. In CAWG terms (see cawgIdentities): the profile's display
 * name is the identity's `name`, and these become its username, uri or
 * address.
 */
export const VERIFIED_IDENTITY_FIELD_LABELS: Record<
	VerifiedIdentityType,
	{ value: string; valueHint: string; provider: string | null }
> = {
	"cawg.web_site": {
		value: "Website URL",
		valueHint: "https://example.com",
		provider: null,
	},
	"cawg.social_media": {
		value: "Username",
		valueHint: "@handle",
		provider: "Profile URL (optional)",
	},
	"cawg.affiliation": {
		value: "Organization URL",
		valueHint: "https://organization.example",
		provider: null,
	},
	"cawg.crypto_wallet": {
		value: "Wallet address",
		valueHint: "CAIP-10, e.g. eip155:1:0x…",
		provider: null,
	},
	"cawg.document_verification": {
		value: "Legal name",
		valueHint: "The name on the verified document",
		provider: null,
	},
};

/** CAWG Identity Assertion 1.3 — signer_payload.role */
export const CREATOR_ROLES = [
	"cawg.creator",
	"cawg.contributor",
	"cawg.editor",
	"cawg.producer",
	"cawg.publisher",
	"cawg.sponsor",
	"cawg.translator",
] as const;
export type CreatorRole = (typeof CREATOR_ROLES)[number];

export const CREATOR_ROLE_LABELS: Record<CreatorRole, string> = {
	"cawg.creator": "Creator",
	"cawg.contributor": "Contributor",
	"cawg.editor": "Editor",
	"cawg.producer": "Producer",
	"cawg.publisher": "Publisher",
	"cawg.sponsor": "Sponsor",
	"cawg.translator": "Translator",
};

/** CAWG Training & Data Mining Assertion 1.1 — entries[key].use */
export const TRAINING_USE_VALUES = [
	"allowed",
	"notAllowed",
	"constrained",
] as const;

export const TRAINING_USE_LABELS: Record<
	(typeof TRAINING_USE_VALUES)[number],
	string
> = {
	allowed: "Allowed",
	notAllowed: "Not allowed",
	constrained: "Allowed with conditions",
};

export const TRAINING_CATEGORIES = [
	"cawg.data_mining",
	"cawg.ai_inference",
	"cawg.ai_training",
	"cawg.ai_generative_training",
] as const;
export type TrainingCategory = (typeof TRAINING_CATEGORIES)[number];

export const TRAINING_CATEGORY_LABELS: Record<TrainingCategory, string> = {
	"cawg.data_mining": "Data mining",
	"cawg.ai_inference": "AI inference",
	"cawg.ai_training": "AI training",
	"cawg.ai_generative_training": "Generative AI training",
};

export const PROFILE_KINDS = ["person", "organization"] as const;

export const declaredIdentitySchema = z.object({
	id: z.string().min(1),
	type: z.enum(VERIFIED_IDENTITY_TYPES),
	provider: z.string().trim(),
	value: z.string().trim().min(1),
});
export type DeclaredIdentity = z.infer<typeof declaredIdentitySchema>;

export const trainingPreferenceSchema = z.object({
	category: z.enum(TRAINING_CATEGORIES),
	use: z.enum(TRAINING_USE_VALUES),
	constraintInfo: z.string(),
});
export type TrainingPreference = z.infer<typeof trainingPreferenceSchema>;

export const profileInputSchema = z.object({
	kind: z.enum(PROFILE_KINDS),
	displayName: z.string().trim().min(1, "A display name is required"),
	website: z.string().trim(),
	defaultRoles: z.array(z.enum(CREATOR_ROLES)),
	verifiedIdentities: z.array(declaredIdentitySchema).max(20),
	training: z.array(trainingPreferenceSchema),
});
export type ProfileInput = z.infer<typeof profileInputSchema>;

export function defaultTraining(): TrainingPreference[] {
	return TRAINING_CATEGORIES.map((category) => ({
		category,
		use: "allowed",
		constraintInfo: "",
	}));
}

export function emptyProfile(displayName = ""): ProfileInput {
	return {
		kind: "person",
		displayName,
		website: "",
		defaultRoles: ["cawg.creator"],
		verifiedIdentities: [],
		training: defaultTraining(),
	};
}
