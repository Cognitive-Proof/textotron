import "server-only";

import { GoogleAuth } from "google-auth-library";

import { env } from "~/env";

/**
 * Client for the c2pa-signing-service (Rust), which signs text with a remote
 * C2PA manifest and verifies pasted text. On Cloud Run it is private, so
 * calls carry a Google ID token audienced to its URL: the metadata server's
 * when this app runs on Cloud Run (its service account needs roles/run.invoker
 * on the service), or Application Default Credentials locally.
 */
const googleAuth = new GoogleAuth();

export type Relationship = "parentOf" | "componentOf" | "inputTo";

export interface CawgVerifiedIdentity {
	type: string;
	name?: string;
	username?: string;
	uri?: string;
	address?: string;
	verifiedAt: string;
	provider: { id: string; name: string };
}

export interface SignRequest {
	text: string;
	format: "markdown" | "text";
	storeOriginal: boolean;
	manifest: {
		title: string;
		claim_generator_info: { name: string; version?: string }[];
		assertions: { label: string; data: unknown }[];
	};
	ingredients: {
		manifestId: string;
		relationship: Relationship;
		title: string;
		/** Where the text quotes this ingredient, as character offsets into `text`. */
		quotes?: { id: string; start: number; end: number }[];
	}[];
	identity?: { verifiedIdentities: CawgVerifiedIdentity[]; roles: string[] };
}

export interface SignResponse {
	signedText: string;
	manifestId: string;
	manifestUrl: string;
	watermarkValue: string;
	originalUrl?: string;
	ingredients?: {
		manifestId: string;
		relationship: Relationship;
		validationFailures: string[];
	}[];
	/** Each quote's character range in `signedText`. */
	quotes?: SignedQuote[];
}

export interface SignedQuote {
	id: string;
	manifestId: string;
	start: number;
	end: number;
}

export interface SkillSignRequest {
	skillMd: string;
	files: { path: string; content: string }[];
	manifest: SignRequest["manifest"];
	identity?: SignRequest["identity"];
}

export interface SkillSignResponse {
	/** The signed SKILL.md; the other files are unchanged. */
	skillMd: string;
	directoryDigest: string;
	manifestId: string;
	manifestUrl: string;
}

export interface SkillVerifyRequest {
	/** SKILL.md exactly as signed. */
	skillMd: string;
	files: { path: string; contentBase64: string }[];
}

export type SkillStatus =
	| "verified"
	| "invalid"
	| "unsigned"
	| "manifestNotFound";

export interface SkillVerifyResponse {
	status: SkillStatus;
	manifestUrl?: string;
	manifestId?: string;
	/** metadata.directory-digest from SKILL.md. */
	expectedDigest?: string;
	/** The digest of the files sent. */
	actualDigest: string;
	title?: string;
	validationState?: "Invalid" | "Valid" | "Trusted";
	validationFailures: string[];
	identities: Record<string, unknown>[];
	identityCredentialValid: boolean;
	report?: Record<string, unknown>;
}

export type SourceStatus = "found" | "manifestNotFound" | "originalNotFound";

export interface VerifiedSource {
	manifestId: string;
	manifestUrl: string;
	status: SourceStatus;
	/**
	 * How the source was found: a watermark, the ISCC of the whole paste, or
	 * an excerpt lookup that found an un-watermarked paste's words in a signed
	 * text (its one span is the whole paste).
	 */
	matchedBy?: "watermark" | "iscc" | "excerpt";
	/** Similarity, 0 to 100, for a source matched by ISCC or by excerpt. */
	similarity?: number;
	originalUrl?: string;
	title?: string;
	validationState?: "Invalid" | "Valid" | "Trusted";
	validationFailures: string[];
	identities: Record<string, unknown>[];
	identityCredentialValid: boolean;
	spans: {
		text: string;
		inOriginal: boolean | null;
		/** For a quoted source: the quote's id, and whether the paste has only part of it. */
		quoteId?: string;
		partial?: boolean;
	}[];
	report?: Record<string, unknown>;
	/**
	 * Signed texts this source quotes within the paste, each checked as a
	 * source, with the quoted words as its spans.
	 */
	quotes?: VerifiedSource[];
}

export interface VerifyResponse {
	sources: VerifiedSource[];
}

/** An error response from the signing service, with its message. */
export class SigningServiceError extends Error {
	constructor(
		readonly status: number,
		message: string,
		/** The quote that doesn't match its source, for a misquote. */
		readonly quoteId?: string,
	) {
		super(message);
		this.name = "SigningServiceError";
	}
}

async function post<T>(path: string, body: unknown): Promise<T> {
	const headers: Record<string, string> = {
		"content-type": "application/json",
	};
	if (env.SIGNING_SERVICE_AUTH === "google") {
		const client = await googleAuth.getIdTokenClient(env.SIGNING_SERVICE_URL);
		const token = await client.idTokenProvider.fetchIdToken(
			env.SIGNING_SERVICE_URL,
		);
		headers.authorization = `Bearer ${token}`;
	}

	const response = await fetch(`${env.SIGNING_SERVICE_URL}${path}`, {
		method: "POST",
		headers,
		body: JSON.stringify(body),
	});
	if (!response.ok) {
		const text = await response.text();
		let message = text;
		let quoteId: string | undefined;
		try {
			const body = JSON.parse(text) as { error?: string; quoteId?: string };
			message = body.error ?? text;
			quoteId = body.quoteId;
		} catch {
			// Not JSON; keep the raw body.
		}
		throw new SigningServiceError(response.status, message, quoteId);
	}
	return (await response.json()) as T;
}

export function signText(request: SignRequest): Promise<SignResponse> {
	return post("/v1/sign", request);
}

export function signSkill(
	request: SkillSignRequest,
): Promise<SkillSignResponse> {
	return post("/v1/sign-skill", request);
}

export function verifyText(text: string): Promise<VerifyResponse> {
	return post("/v1/verify", { text });
}

export function verifySkill(
	request: SkillVerifyRequest,
): Promise<SkillVerifyResponse> {
	return post("/v1/verify-skill", request);
}
