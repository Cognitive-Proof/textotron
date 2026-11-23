"use client";

import { defaultKeymap, history, historyKeymap } from "@codemirror/commands";
import { markdown } from "@codemirror/lang-markdown";
import { EditorState, Transaction } from "@codemirror/state";
import { EditorView, keymap, placeholder } from "@codemirror/view";
import { useEffect, useRef, useState } from "react";

import type { VerifiedSource } from "~/app/_components/source-card";
import {
	hasWatermarkCharacters,
	type Quote,
	stripWatermark,
} from "~/lib/document";
import { QuoteDialog } from "./quote-dialog";
import {
	addQuote,
	type EditorQuote,
	quoteEdit,
	quotes,
	quotesField,
	removeQuote,
	resolvePaste,
	setQuote,
} from "./quotes";

/**
 * The draft's Markdown source, in CodeMirror. With `verifyPaste`, pasting
 * watermarked text strips the watermark and locks the pasted text as a quote;
 * clicking a quote opens a dialog to trim it, unquote it or delete it.
 */
export function SourceEditor({
	value,
	initialQuotes,
	mismatchedQuoteId,
	onChange,
	verifyPaste,
	label,
	placeholder: placeholderText,
	spellCheck,
	className,
}: {
	value: string;
	initialQuotes: Quote[];
	/** A quote signing found doesn't match its source, to mark. */
	mismatchedQuoteId?: string | null;
	onChange: (source: string, quotes: Quote[]) => void;
	verifyPaste?: (text: string) => Promise<VerifiedSource[]>;
	label: string;
	placeholder: string;
	spellCheck: boolean;
	className: string;
}) {
	const parent = useRef<HTMLDivElement>(null);
	const view = useRef<EditorView | null>(null);
	const [open, setOpen] = useState<EditorQuote | null>(null);

	// The view is created once; these keep its handlers current.
	const onChangeRef = useRef(onChange);
	onChangeRef.current = onChange;
	const verifyRef = useRef(verifyPaste);
	verifyRef.current = verifyPaste;

	// biome-ignore lint/correctness/useExhaustiveDependencies: the editor owns the text after it is created.
	useEffect(() => {
		if (!parent.current) return;
		// Drop saved quotes that no longer line up with the text.
		const valid = initialQuotes.filter(
			(q) => value.slice(q.from, q.to) === q.text.slice(q.start, q.end),
		);

		const editor = new EditorView({
			parent: parent.current,
			state: EditorState.create({
				doc: value,
				extensions: [
					history(),
					keymap.of([...defaultKeymap, ...historyKeymap]),
					markdown(),
					EditorView.lineWrapping,
					EditorView.theme({
						"&": { minHeight: "inherit" },
						"&.cm-focused": { outline: "none" },
						".cm-scroller": {
							minHeight: "inherit",
							fontFamily: "inherit",
							lineHeight: "inherit",
						},
						".cm-content": { padding: "1rem" },
					}),
					placeholder(placeholderText),
					EditorView.contentAttributes.of({
						"aria-label": label,
						spellcheck: spellCheck ? "true" : "false",
					}),
					quotes(valid),
					EditorView.updateListener.of((update) => {
						const before = update.startState.field(quotesField);
						const after = update.state.field(quotesField);
						if (!update.docChanged && before === after) return;
						onChangeRef.current(
							update.state.doc.toString(),
							after.map(({ checking: _, mismatch: __, ...q }) => q),
						);
					}),
					EditorView.domEventHandlers({
						paste: (event, view) => pasteQuote(event, view),
						click: (event, view) => {
							const target = event.target as HTMLElement;
							const id = target
								.closest("[data-quote-id]")
								?.getAttribute("data-quote-id");
							const quote = view.state
								.field(quotesField)
								.find((q) => q.id === id);
							if (!quote || quote.checking) return false;
							setOpen(quote);
							return true;
						},
					}),
				],
			}),
		});
		view.current = editor;
		return () => {
			editor.destroy();
			view.current = null;
		};
	}, []);

	useEffect(() => {
		const editor = view.current;
		if (!editor) return;
		const changed = editor.state
			.field(quotesField)
			.filter((q) => Boolean(q.mismatch) !== (q.id === mismatchedQuoteId));
		if (changed.length === 0) return;
		editor.dispatch({
			effects: changed.map((q) =>
				setQuote.of({
					...q,
					mismatch: q.id === mismatchedQuoteId || undefined,
				}),
			),
			annotations: Transaction.addToHistory.of(false),
		});
	}, [mismatchedQuoteId]);

	function pasteQuote(event: ClipboardEvent, editor: EditorView): boolean {
		const verify = verifyRef.current;
		const raw = event.clipboardData?.getData("text/plain") ?? "";
		if (!verify || !hasWatermarkCharacters(raw)) return false;
		event.preventDefault();
		const text = stripWatermark(raw);
		if (!text) return true;

		const { from, to } = editor.state.selection.main;
		const quote: EditorQuote = {
			id: crypto.randomUUID(),
			from,
			to: from + text.length,
			text,
			start: 0,
			end: text.length,
			manifestId: null,
			title: null,
			checking: true,
		};
		editor.dispatch({
			changes: { from, to, insert: text },
			selection: { anchor: quote.to },
			effects: addQuote.of(quote),
			userEvent: "input.paste",
			scrollIntoView: true,
		});
		// The filter refuses a paste over part of another quote.
		if (!editor.state.field(quotesField).some((q) => q.id === quote.id)) {
			return true;
		}

		const settle = (sources: VerifiedSource[]) => {
			// The editor may be gone, or the quote deleted, by the time this lands.
			if (view.current !== editor) return;
			const current = editor.state
				.field(quotesField)
				.find((q) => q.id === quote.id);
			if (!current) return;
			editor.dispatch({
				effects: [
					removeQuote.of(current.id),
					...resolvePaste(current, sources).map((q) => addQuote.of(q)),
				],
				annotations: Transaction.addToHistory.of(false),
			});
		};
		verify(raw).then(settle, () => settle([]));
		return true;
	}

	function trim(quote: EditorQuote, start: number, end: number) {
		const editor = view.current;
		if (!editor) return;
		const current = editor.state
			.field(quotesField)
			.find((q) => q.id === quote.id);
		if (!current) return;
		const insert = current.text.slice(start, end);
		editor.dispatch({
			changes: { from: current.from, to: current.to, insert },
			effects: setQuote.of({
				...current,
				start,
				end,
				to: current.from + insert.length,
				mismatch: undefined,
			}),
			annotations: quoteEdit.of(true),
		});
	}

	function unquote(quote: EditorQuote, deleteText: boolean) {
		const editor = view.current;
		if (!editor) return;
		const current = editor.state
			.field(quotesField)
			.find((q) => q.id === quote.id);
		if (!current) return;
		editor.dispatch({
			changes: deleteText ? { from: current.from, to: current.to } : undefined,
			effects: removeQuote.of(current.id),
			annotations: quoteEdit.of(true),
		});
	}

	return (
		<>
			<div className={className} ref={parent} />
			{open && (
				<QuoteDialog
					onApply={(start, end) => trim(open, start, end)}
					onClose={() => {
						setOpen(null);
						view.current?.focus();
					}}
					onDelete={() => unquote(open, true)}
					onUnquote={() => unquote(open, false)}
					quote={open}
				/>
			)}
		</>
	);
}
