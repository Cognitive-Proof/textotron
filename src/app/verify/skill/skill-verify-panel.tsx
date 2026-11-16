"use client";

import "c2pa-react-component/style.css";
import "c2pa-react-cawg-component/style.css";

import { CAWGManifest } from "c2pa-react-cawg-component";
import { C2paManifest } from "c2pa-react-component";
import { useState } from "react";

import { toDisplayOutcome } from "~/lib/display-outcome";
import {
	readSkill,
	type SkillUpload,
	toBase64,
	type UploadedFile,
	unzipEntries,
} from "~/lib/skill-archive";
import { api, type RouterOutputs } from "~/trpc/react";

type SkillResult = RouterOutputs["verify"]["skill"];

const TONES = {
	good: "border-teal-300 bg-teal-50 text-teal-900",
	warn: "border-amber-300 bg-amber-50 text-amber-900",
	bad: "border-red-300 bg-red-50 text-red-900",
};

function verdict(result: SkillResult): {
	tone: keyof typeof TONES;
	label: string;
} {
	switch (result.status) {
		case "verified":
			return { tone: "good", label: "Verified: unchanged since it was signed" };
		case "invalid":
			return { tone: "bad", label: "Modified after it was signed" };
		case "unsigned":
			return {
				tone: "warn",
				label: "Unsigned: SKILL.md has no C2PA manifest line",
			};
		case "manifestNotFound":
			return {
				tone: "bad",
				label: "SKILL.md links to a manifest Textotron doesn't have",
			};
	}
}

export function SkillVerifyPanel() {
	const [upload, setUpload] = useState<SkillUpload | null>(null);
	const [problem, setProblem] = useState<string | null>(null);
	const verify = api.verify.skill.useMutation();

	const check = (entries: UploadedFile[]) => {
		verify.reset();
		setUpload(null);
		setProblem(null);
		try {
			const skill = readSkill(entries);
			setUpload(skill);
			verify.mutate({
				skillMd: skill.skillMd,
				files: skill.files.map((f) => ({
					path: f.path,
					contentBase64: toBase64(f.bytes),
				})),
			});
		} catch (error) {
			setProblem(error instanceof Error ? error.message : String(error));
		}
	};

	const onZip = async (file: File | undefined) => {
		if (!file) return;
		try {
			check(unzipEntries(new Uint8Array(await file.arrayBuffer())));
		} catch {
			setProblem("That file isn't a zip.");
		}
	};

	const onFolder = async (list: FileList | null) => {
		if (!list?.length) return;
		const entries = await Promise.all(
			[...list].map(async (file) => ({
				path: file.webkitRelativePath || file.name,
				bytes: new Uint8Array(await file.arrayBuffer()),
			})),
		);
		check(entries);
	};

	const result = verify.data;

	return (
		<div className="mt-6">
			<div className="flex flex-wrap gap-3">
				<label className="bg-accent cursor-pointer rounded-md px-5 py-2 font-medium text-white hover:bg-teal-800">
					Choose .zip
					<input
						accept=".zip,application/zip"
						className="sr-only"
						onChange={(e) => {
							void onZip(e.target.files?.[0]);
							e.target.value = "";
						}}
						type="file"
					/>
				</label>
				<label className="cursor-pointer rounded-md border border-stone-300 bg-white px-5 py-2 hover:border-stone-400">
					Choose folder
					<input
						className="sr-only"
						onChange={(e) => {
							void onFolder(e.target.files);
							e.target.value = "";
						}}
						type="file"
						// @ts-expect-error webkitdirectory is not in React's input types.
						webkitdirectory=""
					/>
				</label>
			</div>

			{problem && <p className="mt-4 text-red-700">{problem}</p>}
			{verify.isPending && <p className="mt-4 text-stone-600">Checking…</p>}
			{verify.error && (
				<p className="mt-4 text-red-700">{verify.error.message}</p>
			)}

			{upload && result && <SkillResultCard result={result} upload={upload} />}
		</div>
	);
}

function SkillResultCard({
	result,
	upload,
}: {
	result: SkillResult;
	upload: SkillUpload;
}) {
	const v = verdict(result);
	const signed = result.validationState !== undefined;
	const hashFailed = result.validationState === "Invalid";
	const digestMatches = result.expectedDigest === result.actualDigest;
	// The test certificate is never trusted; anything else is worth showing.
	const failures = result.validationFailures.filter(
		(code) => code !== "signingCredential.untrusted",
	);
	const outcome = toDisplayOutcome(result.report);

	return (
		<article className="mt-8 rounded-lg border border-stone-200 bg-white p-4">
			<p className="font-semibold">
				{result.title ?? (upload.folder || "Skill")}
			</p>
			{result.manifestId && (
				<p className="font-mono text-xs break-all text-stone-500">
					{result.manifestId}
				</p>
			)}

			<p
				className={`mt-3 rounded-md border px-3 py-1.5 text-sm ${TONES[v.tone]}`}
			>
				{v.label}
			</p>

			<ul className="mt-4 space-y-3 text-sm">
				<Check
					label="SKILL.md matches its signature"
					ok={signed ? !hashFailed : null}
				>
					{!signed && result.manifestUrl && (
						<span className="font-mono break-all">{result.manifestUrl}</span>
					)}
					{failures.length > 0 && (
						<span className="font-mono">{failures.join(", ")}</span>
					)}
				</Check>
				<Check
					label={
						upload.files.length === 1
							? "The other file matches the directory digest"
							: `${upload.files.length} other files match the directory digest`
					}
					ok={result.expectedDigest ? digestMatches : null}
				>
					{result.expectedDigest ? (
						!digestMatches && (
							<>
								<span className="block font-mono break-all">
									SKILL.md: {result.expectedDigest}
								</span>
								<span className="block font-mono break-all">
									Files: {result.actualDigest}
								</span>
							</>
						)
					) : (
						<span>SKILL.md has no metadata.directory-digest.</span>
					)}
				</Check>
			</ul>

			{upload.files.length > 0 && (
				<details className="mt-4 text-sm">
					<summary className="cursor-pointer text-stone-600">
						Files checked
					</summary>
					<ul className="mt-2 font-mono text-xs">
						<li>SKILL.md</li>
						{upload.files.map((f) => (
							<li key={f.path}>{f.path}</li>
						))}
					</ul>
				</details>
			)}

			{outcome && (
				<div className="mt-4">
					<C2paManifest level={3} manifest={outcome} plugin={[CAWGManifest]} />
				</div>
			)}

			{result.manifestId && result.status !== "manifestNotFound" && (
				<p className="mt-3 flex flex-wrap gap-3 text-sm">
					<a className="text-accent underline" href={`/d/${result.manifestId}`}>
						Skill page
					</a>
					{result.manifestUrl && (
						<a className="text-accent underline" href={result.manifestUrl}>
							Manifest
						</a>
					)}
				</p>
			)}
		</article>
	);
}

function Check({
	label,
	ok,
	children,
}: {
	label: string;
	/** null when it couldn't be checked. */
	ok: boolean | null;
	children?: React.ReactNode;
}) {
	const mark = ok === null ? "–" : ok ? "✓" : "✗";
	const color =
		ok === null ? "text-stone-400" : ok ? "text-teal-700" : "text-red-700";
	return (
		<li className="flex gap-2">
			<span aria-hidden className={`w-4 font-bold ${color}`}>
				{mark}
			</span>
			<span className="min-w-0">
				<span className="sr-only">
					{ok === null ? "Not checked: " : ok ? "Passed: " : "Failed: "}
				</span>
				{label}
				{children && (
					<span className="mt-1 block text-xs text-stone-600">{children}</span>
				)}
			</span>
		</li>
	);
}
