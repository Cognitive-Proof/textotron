import { z } from "zod";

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
		training: defaultTraining(),
	};
}
