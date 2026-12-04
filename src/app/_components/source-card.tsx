import type { RouterOutputs } from "~/trpc/react";

export type VerifiedSource = RouterOutputs["verify"]["text"]["sources"][number];

interface IdentitySummary {
	issuer?: string;
	verifiedIdentities?: {
		type?: string;
		name?: string;
		username?: string;
		uri?: string;
		address?: string;
		provider?: { name?: string };
	}[];
	c2paAsset?: { role?: string[] };
}

/**
 * "Jane Doe (@jane)", "Jane Doe (https://example.com)", "Jane Doe". `name` is
 * the author; the account is the username, uri or address.
 */
function identityLabel(
	v: NonNullable<IdentitySummary["verifiedIdentities"]>[number],
): string | undefined {
	const account = v.username ?? v.uri ?? v.address;
	if (account && v.name) return `${v.name} (${account})`;
	return v.name ?? account;
}

/** Plain-language verdict for one source. */
export function sourceVerdict(source: VerifiedSource): {
	tone: "good" | "warn" | "bad";
	label: string;
} {
	if (source.status === "manifestNotFound") {
		return { tone: "bad", label: "No credentials found for this watermark" };
	}
	if (source.status === "originalNotFound") {
		return {
			tone: "warn",
			label: "Signed, but the original isn't available to check",
		};
	}
	if (source.validationState === "Invalid") {
		return { tone: "bad", label: "The credentials don't validate" };
	}
	if (source.matchedBy === "iscc") {
		// No watermark: found by the ISCC of the whole text.
		if (source.spans.every((s) => s.inOriginal)) {
			return {
				tone: "good",
				label: "Matches the signed original (found by its content)",
			};
		}
		const similar =
			source.similarity === undefined
				? "Similar"
				: `${source.similarity}% similar`;
		return {
			tone: "warn",
			label: `${similar} to a signed text, found by its content`,
		};
	}
	if (source.matchedBy === "excerpt") {
		// No watermark: the paste's words were found in a signed text.
		return source.spans.every((s) => s.inOriginal)
			? {
					tone: "good",
					label: "Found in a signed text (matched by its words)",
				}
			: { tone: "warn", label: "Shares wording with a signed text" };
	}
	if (source.spans.some((s) => s.quoteId)) {
		// A text quoted inside another: the quote is checked, not a copy.
		return source.spans.some((s) => s.inOriginal === false)
			? { tone: "bad", label: "The quote doesn't match the signed original" }
			: { tone: "good", label: "The quote matches the signed original" };
	}
	if (source.spans.some((s) => s.inOriginal === false)) {
		return { tone: "warn", label: "Changed since it was copied" };
	}
	return { tone: "good", label: "Matches the signed original" };
}

const TONES = {
	good: "border-teal-300 bg-teal-50 text-teal-900",
	warn: "border-amber-300 bg-amber-50 text-amber-900",
	bad: "border-red-300 bg-red-50 text-red-900",
};

/**
 * One signed source found in pasted text: the verdict and the quoted spans,
 * plus a short identity and validation summary unless `children` replaces it
 * with fuller credentials.
 */
export function SourceCard({
	source,
	action,
	children,
}: {
	source: VerifiedSource;
	action?: React.ReactNode;
	children?: React.ReactNode;
}) {
	const verdict = sourceVerdict(source);
	const identities = children ? [] : (source.identities as IdentitySummary[]);
	// The test certificate is never trusted; anything else is worth showing.
	const failures = source.validationFailures.filter(
		(code) => code !== "signingCredential.untrusted",
	);
	const untrustedSigner = source.validationFailures.includes(
		"signingCredential.untrusted",
	);

	return (
		<article className="rounded-lg border border-stone-200 bg-white p-4">
			<div className="flex flex-wrap items-start justify-between gap-3">
				<div>
					<p className="font-semibold">{source.title ?? "Untitled"}</p>
					<p className="font-mono text-xs break-all text-stone-500">
						{source.manifestId}
					</p>
				</div>
				{action}
			</div>

			<p
				className={`mt-3 rounded-md border px-3 py-1.5 text-sm ${TONES[verdict.tone]}`}
			>
				{verdict.label}
			</p>

			{identities.map((identity, i) => (
				<div className="mt-3 text-sm" key={identity.issuer ?? i}>
					<p>
						<span className="text-stone-500">Signed as </span>
						{identity.verifiedIdentities
							?.map(identityLabel)
							.filter(Boolean)
							.join(", ") || "an unnamed identity"}
						{identity.c2paAsset?.role?.length ? (
							<span className="text-stone-500">
								{" "}
								(
								{identity.c2paAsset.role
									.map((r) => r.replace("cawg.", ""))
									.join(", ")}
								)
							</span>
						) : null}
					</p>
					<p className="text-xs text-stone-500">
						{source.identityCredentialValid
							? "Identity credential valid. "
							: "Identity credential not from a trusted issuer. "}
						{identity.verifiedIdentities?.[0]?.provider?.name}
					</p>
				</div>
			))}

			{source.spans.length > 0 && (
				<ul className="mt-3 space-y-2">
					{source.spans.map((span, i) => (
						<li
							className="border-l-2 pl-3 text-sm"
							// biome-ignore lint/suspicious/noArrayIndexKey: spans are a fixed list from one response, and two can have the same text.
							key={i}
							style={{
								borderColor:
									span.inOriginal === false
										? "#f59e0b"
										: span.inOriginal
											? "#14b8a6"
											: "#d6d3d1",
							}}
						>
							<span className="line-clamp-3 font-serif">{span.text}</span>
							{span.partial && (
								<span className="text-xs text-stone-500">
									Part of a longer quote
								</span>
							)}
							{span.inOriginal === false && (
								<span className="text-xs text-amber-800">
									{source.matchedBy === "iscc"
										? "Differs from the original"
										: "Not in the original"}
								</span>
							)}
						</li>
					))}
				</ul>
			)}

			{source.quotes && source.quotes.length > 0 && (
				<section className="mt-4 space-y-3 border-l-2 border-stone-200 pl-3">
					<h3 className="text-sm font-semibold">
						Quotes{" "}
						{source.quotes.length === 1
							? "a signed text"
							: `${source.quotes.length} signed texts`}{" "}
						in what you pasted
					</h3>
					{source.quotes.map((quoted) => (
						<SourceCard key={quoted.manifestId} source={quoted} />
					))}
				</section>
			)}

			{children && <div className="mt-4">{children}</div>}

			{!children && (failures.length > 0 || untrustedSigner) && (
				<details className="mt-3 text-xs text-stone-600">
					<summary className="cursor-pointer">Validation details</summary>
					{untrustedSigner && (
						<p className="mt-1">
							Signed with a test certificate (signingCredential.untrusted).
						</p>
					)}
					{failures.length > 0 && (
						<p className="mt-1 font-mono">{failures.join(", ")}</p>
					)}
				</details>
			)}

			<p className="mt-3 flex flex-wrap gap-3 text-sm">
				{source.status === "found" && (
					<a className="text-accent underline" href={`/d/${source.manifestId}`}>
						Read the original
					</a>
				)}
				{source.status !== "manifestNotFound" && (
					<a className="text-accent underline" href={source.manifestUrl}>
						Manifest
					</a>
				)}
				{source.originalUrl && (
					<a className="text-accent underline" href={source.originalUrl}>
						Original source
					</a>
				)}
			</p>
		</article>
	);
}
