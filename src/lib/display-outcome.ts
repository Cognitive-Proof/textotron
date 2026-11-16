import type {
	Ingredient,
	Manifest,
	ManifestEntry,
	SignatureInfo,
	ValidationResults,
	VerificationOutcome,
} from "c2pa-react-component-types";

/** A manifest in c2pa-rs's reader report (`Reader::json()`), as /v1/verify returns it. */
interface ReaderManifest {
	label?: string;
	title?: string;
	instance_id?: string;
	claim_generator?: string;
	claim_generator_info?: Record<string, string>[];
	signature_info?: SignatureInfo;
	assertions?: { label: string; data: unknown; instance?: number }[];
	ingredients?: Ingredient[];
}

interface ReaderReport {
	active_manifest?: string;
	manifests?: Record<string, ReaderManifest>;
	validation_results?: {
		activeManifest: ValidationResults;
		ingredientDeltas?: {
			ingredientAssertionURI: string;
			validationDeltas: ValidationResults;
		}[];
	};
	validation_state?: string;
}

/**
 * Reshapes the signing service's c2pa-rs report into the VerificationOutcome
 * c2pa-react-component and c2pa-react-cawg-component render.
 *
 * Both describe the same data. The differences: assertions are a list in
 * c2pa-rs and a map by label in the components (with `__n` suffixes for
 * repeated labels, as the CAWG component expects for `cawg.identity__1`),
 * and manifest fields are camelCase. Ingredients already use c2pa-rs's own
 * shape on both sides. CAWG identity assertions arrive as c2pa-rs's
 * validated summary (issuer, verifiedIdentities, c2paAsset), which is what
 * the CAWG component reads.
 */
export function toDisplayOutcome(
	report: Record<string, unknown> | undefined,
): VerificationOutcome | undefined {
	const store = report as ReaderReport | undefined;
	if (!store?.manifests || !store.active_manifest) return undefined;
	const active = store.active_manifest;

	const entries = Object.entries(store.manifests);
	// The active manifest first, then its ingredients' manifests.
	entries.sort(([a], [b]) => Number(b === active) - Number(a === active));

	const manifests: Manifest[] = [];
	const byId: Record<string, ManifestEntry> = {};
	for (const [id, manifest] of entries) {
		const assertions = assertionMap(manifest.assertions ?? []);
		const signatureInfo = manifest.signature_info ?? {};
		const claimGeneratorInfo = (manifest.claim_generator_info ?? []).map(
			(info) => ({ ...info, name: info.name ?? "" }),
		);
		const ingredients = manifest.ingredients ?? [];

		manifests.push({
			id,
			title: manifest.title ?? "",
			claimGenerator: manifest.claim_generator ?? null,
			claimGeneratorInfo: claimGeneratorInfo as Manifest["claimGeneratorInfo"],
			instanceId: manifest.instance_id ?? "",
			signatureInfo: {
				alg: signatureInfo.alg ?? "",
				issuer: signatureInfo.issuer ?? "",
				common_name: signatureInfo.common_name ?? "",
				cert_serial_number: signatureInfo.cert_serial_number ?? "",
			},
			assertions,
			credentials: [],
			thumbnail: null,
			// The display type declares an empty tuple; the components read the
			// c2pa-rs ingredient shape.
			ingredients: ingredients as unknown as Manifest["ingredients"],
		});
		byId[id] = {
			id,
			label: manifest.label ?? id,
			title: manifest.title,
			claimGenerator: manifest.claim_generator ?? null,
			claimGeneratorInfo,
			instanceId: manifest.instance_id,
			signatureInfo,
			assertions,
			ingredients,
		};
	}

	const state =
		store.validation_state === "Invalid"
			? "Invalid"
			: store.validation_state
				? "Valid"
				: "Unknown";
	return {
		state: state !== "Invalid",
		manifests,
		manifestStore: {
			activeManifest: active,
			manifests: byId,
			validation_results: store.validation_results,
			validation_state: state,
		},
	};
}

function assertionMap(
	assertions: NonNullable<ReaderManifest["assertions"]>,
): Record<string, unknown> {
	const map: Record<string, unknown> = {};
	for (const { label, data, instance } of assertions) {
		map[instance && instance > 1 ? `${label}__${instance - 1}` : label] = data;
	}
	return map;
}
