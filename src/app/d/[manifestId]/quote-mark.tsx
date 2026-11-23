import Link from "next/link";
import type { ComponentProps } from "react";

export interface QuoteSource {
	manifestId: string;
	title: string | null;
	author: string | null;
}

type QuoteProps = ComponentProps<"q"> & {
	node?: unknown;
	"data-quote"?: string;
	"data-source"?: string;
	"data-first"?: string;
	"data-last"?: string;
};

/**
 * The `q` element for the quotes remarkQuotes marks. The last piece of a
 * quote is followed by a marker that opens a popover naming the quoted text.
 * The marker's glyph and the quotation marks come from CSS, so copying the
 * page copies only the quoted words, which keep their watermark.
 */
export function quoteComponents(sources: QuoteSource[]) {
	return {
		q: ({ node: _, children, ...props }: QuoteProps) => {
			const id = props["data-quote"];
			const source = sources.find((s) => s.manifestId === props["data-source"]);
			const last = id && source && props["data-last"] !== undefined;
			return (
				<>
					<q
						{...props}
						id={props["data-first"] !== undefined ? `quote-${id}` : undefined}
					>
						{children}
					</q>
					{last && (
						<>
							<button
								aria-label={`Quoted from ${source.title ?? "a signed text"}`}
								className="quote-marker"
								popoverTarget={`quote-source-${id}`}
								type="button"
							/>
							<span
								className="quote-source"
								id={`quote-source-${id}`}
								popover="auto"
							>
								<span className="block text-xs text-stone-500">
									Quoted from
								</span>
								<Link
									className="text-accent font-semibold underline"
									href={`/d/${source.manifestId}`}
								>
									{source.title ?? "A signed text"}
								</Link>
								{source.author && (
									<span className="block text-stone-600">
										by {source.author}
									</span>
								)}
								<span className="mt-1 block text-xs text-stone-500">
									Checked against the signed original when this text was signed.
								</span>
							</span>
						</>
					)}
				</>
			);
		},
	};
}
