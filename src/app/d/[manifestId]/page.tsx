import { TRPCError } from "@trpc/server";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { cache } from "react";
import MarkdownEncoder from "react-markdown-encoder";
import remarkGfm from "remark-gfm";

import { SiteHeader } from "~/app/_components/site-header";
import { RELATIONSHIP_LABELS, type Relationship } from "~/lib/document";
import { remarkQuotes } from "~/lib/remark-quotes";
import { api } from "~/trpc/server";
import { PublishedSkill } from "./published-skill";
import { quoteComponents } from "./quote-mark";

type Params = { params: Promise<{ manifestId: string }> };

const loadPublished = cache(async (manifestId: string) =>
	api.document
		.published({ manifestId: decodeURIComponent(manifestId) })
		.catch((error: unknown) => {
			if (error instanceof TRPCError && error.code === "NOT_FOUND") notFound();
			throw error;
		}),
);

export async function generateMetadata({ params }: Params): Promise<Metadata> {
	const text = await loadPublished((await params).manifestId);
	return { title: `${text.title || "Untitled"} · Textotron` };
}

/**
 * The signed text, rendered with its watermark in every paragraph, heading
 * and list item, so copies lead back to the manifest. Rendered on the
 * server, so the watermark is in the HTML itself.
 */
export default async function PublishedTextPage({ params }: Params) {
	const text = await loadPublished((await params).manifestId);

	if (text.skill) {
		return (
			<>
				<SiteHeader />
				<PublishedSkill
					author={text.author}
					manifestId={text.manifestId}
					manifestUrl={text.manifestUrl}
					signedAt={text.signedAt}
					signedText={text.signedText}
					skill={text.skill}
				/>
			</>
		);
	}

	return (
		<>
			<SiteHeader />
			<main className="mx-auto grid max-w-5xl gap-10 px-4 py-10 lg:grid-cols-[1fr_16rem]">
				<article className="prose-text min-w-0">
					<MarkdownEncoder
						components={quoteComponents(text.quoteSources)}
						remarkPlugins={[
							remarkGfm,
							[
								remarkQuotes,
								{ markdown: text.signedText, quotes: text.quotes },
							],
						]}
						text={text.watermarkValue ?? undefined}
					>
						{text.signedText}
					</MarkdownEncoder>
				</article>

				<aside className="space-y-4 text-sm lg:border-l lg:border-stone-200 lg:pl-6">
					<div>
						<h2 className="font-semibold">Content Credentials</h2>
						<p className="mt-1 text-stone-600">
							Signed
							{text.author ? ` by ${text.author}` : ""} on{" "}
							{text.signedAt?.toLocaleDateString()}. Text copied from this page
							carries an invisible watermark that leads back here.
						</p>
					</div>
					<dl className="space-y-2">
						<div>
							<dt className="text-stone-500">Manifest</dt>
							<dd className="font-mono text-xs break-all">
								{text.manifestUrl ? (
									<a className="text-accent underline" href={text.manifestUrl}>
										{text.manifestId}
									</a>
								) : (
									text.manifestId
								)}
							</dd>
						</div>
						{text.originalUrl && (
							<div>
								<dt className="text-stone-500">Original</dt>
								<dd>
									<a className="text-accent underline" href={text.originalUrl}>
										Signed source
									</a>
								</dd>
							</div>
						)}
					</dl>
					{text.ingredients.length > 0 && (
						<div>
							<h3 className="font-semibold">Uses</h3>
							<ul className="mt-1 space-y-1">
								{text.ingredients.map((i) => {
									const quotes = text.quotes.filter(
										(q) => q.manifestId === i.manifestId,
									);
									const [first] = quotes;
									return (
										<li key={i.manifestId}>
											<Link
												className="text-accent underline"
												href={`/d/${i.manifestId}`}
											>
												{i.title}
											</Link>{" "}
											<span className="text-stone-500">
												{RELATIONSHIP_LABELS[i.relationship as Relationship] ??
													i.relationship}
											</span>
											{first && (
												<a
													className="block text-xs text-stone-500 underline"
													href={`#quote-${first.id}`}
												>
													Quoted{" "}
													{quotes.length === 1
														? "once"
														: `${quotes.length} times`}
												</a>
											)}
										</li>
									);
								})}
							</ul>
						</div>
					)}
					<Link className="text-accent inline-block underline" href="/verify">
						Verify a copy
					</Link>
				</aside>
			</main>
		</>
	);
}
