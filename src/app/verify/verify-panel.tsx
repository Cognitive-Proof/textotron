"use client";

import "c2pa-react-component/style.css";
import "c2pa-react-cawg-component/style.css";

import { CAWGManifest } from "c2pa-react-cawg-component";
import { C2paManifest } from "c2pa-react-component";
import { useState } from "react";

import { SourceCard } from "~/app/_components/source-card";
import { toDisplayOutcome } from "~/lib/display-outcome";
import { hasWatermarkCharacters } from "~/lib/document";
import { api } from "~/trpc/react";

export function VerifyPanel() {
	const [text, setText] = useState("");
	const verify = api.verify.text.useMutation();
	const result = verify.data;

	return (
		<div className="mt-6">
			<textarea
				aria-label="Text to verify"
				className="focus:border-accent min-h-48 w-full rounded-md border border-stone-300 bg-white p-4 font-serif focus:outline-none"
				onChange={(e) => setText(e.target.value)}
				placeholder="Paste text here…"
				value={text}
			/>
			<button
				className="bg-accent mt-3 rounded-md px-5 py-2 font-medium text-white hover:bg-teal-800 disabled:opacity-50"
				disabled={!text.trim() || verify.isPending}
				onClick={() => verify.mutate({ text })}
				type="button"
			>
				{verify.isPending ? "Checking…" : "Verify"}
			</button>

			{verify.error && (
				<p className="mt-4 text-red-700">{verify.error.message}</p>
			)}

			{result && (
				<section className="mt-8 space-y-4">
					{result.sources.length === 0 ? (
						<p className="rounded-md border border-stone-300 bg-white p-4 text-stone-700">
							{hasWatermarkCharacters(verify.variables?.text ?? "")
								? "The text has hidden characters, but no complete watermark. The quote may be too short, or it was copied in a way that dropped the watermark."
								: "No watermark found, and no signed text contains this wording. Excerpts need about 12 words to be found. The text wasn't copied from a signed page, or it was changed too much to recognize."}
						</p>
					) : (
						<>
							<h2 className="text-xl font-semibold">
								{result.sources.length} signed source
								{result.sources.length === 1 ? "" : "s"}
							</h2>
							{result.sources.map((source) => {
								const outcome = toDisplayOutcome(source.report);
								return (
									<SourceCard key={source.manifestId} source={source}>
										{outcome && (
											<C2paManifest
												level={3}
												manifest={outcome}
												plugin={[CAWGManifest]}
											/>
										)}
									</SourceCard>
								);
							})}
						</>
					)}
				</section>
			)}
		</div>
	);
}
