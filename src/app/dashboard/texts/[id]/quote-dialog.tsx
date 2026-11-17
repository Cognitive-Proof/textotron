"use client";

import { useEffect, useRef, useState } from "react";

import type { EditorQuote } from "./quotes";

/**
 * Changes where a quote starts and ends within the text that was pasted, by
 * the sliders or by selecting part of the pasted text. Can also turn the
 * quote back into ordinary text, or delete it.
 */
export function QuoteDialog({
	quote,
	onApply,
	onUnquote,
	onDelete,
	onClose,
}: {
	quote: EditorQuote;
	onApply: (start: number, end: number) => void;
	onUnquote: () => void;
	onDelete: () => void;
	onClose: () => void;
}) {
	const dialog = useRef<HTMLDialogElement>(null);
	const textRef = useRef<HTMLParagraphElement>(null);
	const [start, setStart] = useState(quote.start);
	const [end, setEnd] = useState(quote.end);
	const length = quote.text.length;

	useEffect(() => {
		dialog.current?.showModal();
	}, []);

	function close(action?: () => void) {
		action?.();
		dialog.current?.close();
	}

	/** The selection inside the pasted text, as offsets into it. */
	function quoteSelection() {
		const selection = window.getSelection();
		const container = textRef.current;
		if (!selection || selection.rangeCount === 0 || !container) return;
		const range = selection.getRangeAt(0);
		if (!container.contains(range.commonAncestorContainer)) return;
		const offset = (node: Node, at: number) => {
			const before = document.createRange();
			before.setStart(container, 0);
			before.setEnd(node, at);
			return before.toString().length;
		};
		// Widen a selection that stops partway through a word to the whole word.
		let from = offset(range.startContainer, range.startOffset);
		let to = offset(range.endContainer, range.endOffset);
		while (from > 0 && /\w/.test(quote.text[from - 1] ?? "")) from--;
		while (to < length && /\w/.test(quote.text[to] ?? "")) to++;
		if (to > from) {
			setStart(from);
			setEnd(to);
		}
		selection.removeAllRanges();
	}

	const changed = start !== quote.start || end !== quote.end;

	return (
		<dialog
			className="m-auto w-[min(40rem,calc(100vw-2rem))] rounded-lg border border-stone-200 bg-white p-0 shadow-xl backdrop:bg-stone-900/40"
			onClose={onClose}
			ref={dialog}
		>
			<div className="space-y-4 p-5">
				<div>
					<h2 className="text-lg font-semibold">Quote</h2>
					<p className="text-sm text-stone-600">
						{quote.manifestId ? (
							<>
								From{" "}
								<a
									className="text-accent underline"
									href={`/d/${quote.manifestId}`}
									rel="noreferrer"
									target="_blank"
								>
									{quote.title ?? "a signed text"}
								</a>
							</>
						) : (
							"The watermark didn't lead to a signed text, so this can't be signed as a quote. Make it editable or delete it."
						)}
					</p>
					{quote.mismatch && (
						<p className="mt-2 rounded-md border border-red-300 bg-red-50 px-3 py-1.5 text-sm text-red-900">
							This doesn't match the signed original. Quote only what the
							original says, or make it editable.
						</p>
					)}
				</div>

				<div>
					<p className="text-xs text-stone-500">
						The text you pasted. The highlighted part is in your draft; select
						part of it to quote just that.
					</p>
					<p
						className="mt-1 max-h-64 overflow-y-auto rounded-md border border-stone-200 bg-stone-50 p-3 font-serif text-sm whitespace-pre-wrap"
						ref={textRef}
					>
						<span className="text-stone-400">{quote.text.slice(0, start)}</span>
						<mark className="rounded-sm bg-teal-100 text-stone-900">
							{quote.text.slice(start, end)}
						</mark>
						<span className="text-stone-400">{quote.text.slice(end)}</span>
					</p>
					<button
						className="mt-2 rounded-md border border-stone-300 px-2 py-1 text-xs hover:border-stone-400"
						onClick={quoteSelection}
						// Keep the selection in the text when the button is pressed.
						onMouseDown={(e) => e.preventDefault()}
						type="button"
					>
						Quote the selected text
					</button>
				</div>

				<div className="grid gap-3 sm:grid-cols-2">
					<label className="block text-sm">
						<span>Start: {start}</span>
						<input
							className="w-full accent-teal-700"
							max={end - 1}
							min={0}
							onChange={(e) => setStart(Number(e.target.value))}
							type="range"
							value={start}
						/>
					</label>
					<label className="block text-sm">
						<span>
							End: {end} of {length}
						</span>
						<input
							className="w-full accent-teal-700"
							max={length}
							min={start + 1}
							onChange={(e) => setEnd(Number(e.target.value))}
							type="range"
							value={end}
						/>
					</label>
				</div>

				<div className="flex flex-wrap items-center justify-between gap-2 border-t border-stone-200 pt-4">
					<div className="flex gap-3 text-sm">
						<button
							className="text-stone-600 hover:underline"
							onClick={() => close(onUnquote)}
							type="button"
						>
							Make it editable
						</button>
						<button
							className="text-red-700 hover:underline"
							onClick={() => close(onDelete)}
							type="button"
						>
							Delete quote
						</button>
					</div>
					<div className="flex gap-2">
						<button
							className="rounded-md border border-stone-300 px-3 py-1.5 text-sm hover:border-stone-400"
							onClick={() => close()}
							type="button"
						>
							Cancel
						</button>
						<button
							className="bg-accent rounded-md px-3 py-1.5 text-sm font-medium text-white hover:bg-teal-800 disabled:opacity-50"
							disabled={!changed}
							onClick={() => close(() => onApply(start, end))}
							type="button"
						>
							Apply
						</button>
					</div>
				</div>
			</div>
		</dialog>
	);
}
