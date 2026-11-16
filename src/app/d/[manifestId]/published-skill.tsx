import MarkdownEncoder from "react-markdown-encoder";
import remarkGfm from "remark-gfm";

import { SkillFiles } from "~/app/dashboard/texts/[id]/signed-text";
import { parseSkillMd } from "~/lib/document";

/**
 * A signed Agent Skill's public page. Skills carry no watermark: their
 * credential is the manifest line in SKILL.md and the directory digest.
 */
export function PublishedSkill({
	skill,
	signedText,
	manifestId,
	manifestUrl,
	author,
	signedAt,
}: {
	skill: {
		name: string;
		description: string;
		directoryDigest: string | null;
		files: { path: string; content: string }[];
	};
	signedText: string;
	manifestId: string;
	manifestUrl: string | null;
	author: string | null;
	signedAt: Date | null;
}) {
	return (
		<main className="mx-auto grid max-w-5xl gap-10 px-4 py-10 lg:grid-cols-[1fr_16rem]">
			<div className="min-w-0">
				<p className="font-mono text-sm text-stone-500">Agent Skill</p>
				<h1 className="mt-1 font-mono text-3xl font-bold">{skill.name}</h1>
				<p className="mt-2 text-lg text-stone-700">{skill.description}</p>
				<a
					className="bg-accent mt-4 inline-block rounded-md px-4 py-2 font-medium text-white hover:bg-teal-800"
					href={`/api/skills/${manifestId}`}
				>
					Download skill (.zip)
				</a>

				<div className="prose-text mt-8 rounded-md border border-stone-200 bg-white p-6">
					<MarkdownEncoder remarkPlugins={[remarkGfm]}>
						{parseSkillMd(signedText).body}
					</MarkdownEncoder>
				</div>

				<h2 className="mt-8 font-semibold">Files, as signed</h2>
				<SkillFiles files={skill.files} skillMd={signedText} />
			</div>

			<aside className="space-y-4 text-sm lg:border-l lg:border-stone-200 lg:pl-6">
				<div>
					<h2 className="font-semibold">Content Credentials</h2>
					<p className="mt-1 text-stone-600">
						Signed{author ? ` by ${author}` : ""} on{" "}
						{signedAt?.toLocaleDateString()}. SKILL.md links to its C2PA
						manifest, and its directory digest covers every other file, so any
						change to the skill shows.
					</p>
				</div>
				<dl className="space-y-2">
					<div>
						<dt className="text-stone-500">Manifest</dt>
						<dd className="font-mono text-xs break-all">
							{manifestUrl ? (
								<a className="text-accent underline" href={manifestUrl}>
									{manifestId}
								</a>
							) : (
								manifestId
							)}
						</dd>
					</div>
					{skill.directoryDigest && (
						<div>
							<dt className="text-stone-500">Directory digest</dt>
							<dd className="font-mono text-xs break-all">
								{skill.directoryDigest}
							</dd>
						</div>
					)}
				</dl>
				<div>
					<h3 className="font-semibold">Verify it</h3>
					<p className="mt-1 text-stone-600">
						Unzip the skill and run the verifier from{" "}
						<a
							className="text-accent underline"
							href="https://github.com/Cognitive-Proof/c2pa-skill-example"
						>
							c2pa-skill-example
						</a>
						. It fetches the manifest from the URL in SKILL.md:
					</p>
					<pre className="mt-2 overflow-x-auto rounded bg-stone-100 p-2 text-xs">
						cargo run -- verify {skill.name}
					</pre>
					<p className="mt-2 text-xs text-stone-500">
						This follows a proposal for Agent Skills
						(agentskills/agentskills#651) and unmerged C2PA changes, so other
						C2PA validators may not read it yet.
					</p>
				</div>
			</aside>
		</main>
	);
}
