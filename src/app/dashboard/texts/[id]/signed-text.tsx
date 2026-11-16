"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import MarkdownEncoder from "react-markdown-encoder";
import remarkGfm from "remark-gfm";

import { RELATIONSHIP_LABELS, type Relationship } from "~/lib/document";
import { api } from "~/trpc/react";

export function SignedText({
	document,
}: {
	document: {
		id: string;
		kind: "text" | "skill";
		files: { path: string; content: string }[];
		directoryDigest: string | null;
		title: string;
		signedText: string;
		manifestId: string;
		manifestUrl: string | null;
		originalUrl: string | null;
		signedAt: Date | null;
		ingredients: { manifestId: string; title: string; relationship: string }[];
	};
}) {
	const router = useRouter();
	const isSkill = document.kind === "skill";
	const newVersion = api.document.newVersion.useMutation({
		onSuccess: ({ id }) => router.push(`/dashboard/texts/${id}`),
	});

	return (
		<div className="grid gap-8 lg:grid-cols-[1fr_20rem]">
			<div className="min-w-0">
				<h1 className="text-3xl font-bold">{document.title || "Untitled"}</h1>
				{isSkill ? (
					<SkillFiles files={document.files} skillMd={document.signedText} />
				) : (
					// The author's own copy, without a watermark.
					<div className="prose-text mt-6 rounded-md border border-stone-200 bg-white p-6">
						<MarkdownEncoder remarkPlugins={[remarkGfm]}>
							{document.signedText}
						</MarkdownEncoder>
					</div>
				)}
			</div>

			<aside className="space-y-6 text-sm">
				<div className="rounded-md border border-teal-300 bg-teal-50 p-3 text-teal-900">
					Signed {document.signedAt?.toLocaleString()}. Signed texts can&apos;t
					be changed.
				</div>
				<div className="space-y-2">
					<Link
						className="bg-accent block rounded-md px-4 py-2 text-center font-medium text-white hover:bg-teal-800"
						href={`/d/${document.manifestId}`}
					>
						Open public page
					</Link>
					{isSkill && (
						<a
							className="block rounded-md border border-stone-300 bg-white px-4 py-2 text-center hover:border-stone-400"
							href={`/api/skills/${document.manifestId}`}
						>
							Download skill (.zip)
						</a>
					)}
					<button
						className="w-full rounded-md border border-stone-300 bg-white px-4 py-2 hover:border-stone-400 disabled:opacity-50"
						disabled={newVersion.isPending}
						onClick={() => newVersion.mutate({ id: document.id })}
						type="button"
					>
						Start a new version
					</button>
					{newVersion.error && (
						<p className="text-red-700">{newVersion.error.message}</p>
					)}
				</div>
				<dl className="space-y-2">
					{document.directoryDigest && (
						<div>
							<dt className="text-stone-500">Directory digest</dt>
							<dd className="font-mono text-xs break-all">
								{document.directoryDigest}
							</dd>
						</div>
					)}
					<div>
						<dt className="text-stone-500">Manifest</dt>
						<dd className="font-mono text-xs break-all">
							{document.manifestUrl ? (
								<a
									className="text-accent underline"
									href={document.manifestUrl}
								>
									{document.manifestId}
								</a>
							) : (
								document.manifestId
							)}
						</dd>
					</div>
					{document.originalUrl && (
						<div>
							<dt className="text-stone-500">Stored original</dt>
							<dd>
								<a
									className="text-accent underline"
									href={document.originalUrl}
								>
									Download
								</a>
							</dd>
						</div>
					)}
				</dl>
				{document.ingredients.length > 0 && (
					<section>
						<h2 className="font-semibold">Ingredients</h2>
						<ul className="mt-2 space-y-1">
							{document.ingredients.map((i) => (
								<li key={i.manifestId}>
									<a
										className="text-accent underline"
										href={`/d/${i.manifestId}`}
									>
										{i.title}
									</a>{" "}
									<span className="text-stone-500">
										{RELATIONSHIP_LABELS[i.relationship as Relationship] ??
											i.relationship}
									</span>
								</li>
							))}
						</ul>
					</section>
				)}
			</aside>
		</div>
	);
}

/** A signed skill's files, exactly as signed: SKILL.md first. */
export function SkillFiles({
	skillMd,
	files,
}: {
	skillMd: string;
	files: { path: string; content: string }[];
}) {
	return (
		<div className="mt-6 space-y-3">
			{[{ path: "SKILL.md", content: skillMd }, ...files].map((file, i) => (
				<details
					className="rounded-md border border-stone-200 bg-white"
					key={file.path}
					open={i === 0}
				>
					<summary className="cursor-pointer px-4 py-2 font-mono text-sm">
						{file.path}
					</summary>
					<pre className="overflow-x-auto border-t border-stone-200 bg-stone-50 p-4 text-xs leading-relaxed">
						{file.content}
					</pre>
				</details>
			))}
		</div>
	);
}
