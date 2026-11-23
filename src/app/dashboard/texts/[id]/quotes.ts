import { invertedEffects } from "@codemirror/commands";
import {
	Annotation,
	type ChangeDesc,
	EditorState,
	type Extension,
	StateEffect,
	StateField,
} from "@codemirror/state";
import { Decoration, type DecorationSet, EditorView } from "@codemirror/view";

import type { VerifiedSource } from "~/app/_components/source-card";
import { type Quote, stripWatermark } from "~/lib/document";

/**
 * A quote in the editor: `checking` while its paste is being verified, and
 * `mismatch` when signing found it doesn't match its source.
 */
export type EditorQuote = Quote & { checking?: boolean; mismatch?: boolean };

/** Marks a change the quote filter lets through: the quote dialog's edits. */
export const quoteEdit = Annotation.define<boolean>();

function mapQuote(q: EditorQuote, mapping: ChangeDesc) {
	const from = mapping.mapPos(q.from, 1);
	const to = mapping.mapPos(q.to, -1);
	return to - from === q.end - q.start ? { ...q, from, to } : undefined;
}

export const addQuote = StateEffect.define<EditorQuote>({ map: mapQuote });
/** Replaces the quote with the same id, or adds it. */
export const setQuote = StateEffect.define<EditorQuote>({ map: mapQuote });
export const removeQuote = StateEffect.define<string>();

/**
 * The draft's quotes, mapped through every edit. A quote whose text changed
 * length (it was deleted, or the filter was bypassed) is dropped.
 */
export const quotesField = StateField.define<readonly EditorQuote[]>({
	create: () => [],
	update(quotes, tr) {
		let next = quotes;
		if (tr.docChanged) {
			next = quotes.flatMap((q) => mapQuote(q, tr.changes) ?? []);
		}
		for (const effect of tr.effects) {
			if (effect.is(addQuote)) next = [...next, effect.value];
			else if (effect.is(setQuote)) {
				const id = effect.value.id;
				next = [...next.filter((q) => q.id !== id), effect.value];
			} else if (effect.is(removeQuote)) {
				next = next.filter((q) => q.id !== effect.value);
			}
		}
		return next === quotes ? quotes : [...next].sort((a, b) => a.from - b.from);
	},
});

const quoteDecorations = StateField.define<DecorationSet>({
	create: (state) => decorate(state.field(quotesField)),
	update: (decorations, tr) =>
		tr.startState.field(quotesField) === tr.state.field(quotesField)
			? decorations
			: decorate(tr.state.field(quotesField)),
	provide: (field) => [
		EditorView.decorations.from(field),
		// The caret skips over a quote, and Backspace deletes it whole.
		EditorView.atomicRanges.of((view) => view.state.field(field)),
	],
});

function decorate(quotes: readonly EditorQuote[]): DecorationSet {
	return Decoration.set(
		quotes.map((q) =>
			Decoration.mark({
				class: q.checking
					? "cm-quote cm-quote-checking"
					: q.mismatch
						? "cm-quote cm-quote-mismatch"
						: q.manifestId
							? "cm-quote"
							: "cm-quote cm-quote-unknown",
				attributes: {
					"data-quote-id": q.id,
					title: q.checking
						? "Checking the quote…"
						: q.mismatch
							? `This doesn't match ${q.title ?? "its source"}. Click to change it.`
							: `Quote from ${q.title ?? "an unknown source"}. Click to change it.`,
				},
			}).range(q.from, q.to),
		),
		true,
	);
}

/** Rejects edits inside a quote, unless they replace the whole quote. */
const protectQuotes = EditorState.transactionFilter.of((tr) => {
	if (
		!tr.docChanged ||
		tr.annotation(quoteEdit) ||
		tr.isUserEvent("undo") ||
		tr.isUserEvent("redo")
	) {
		return tr;
	}
	const quotes = tr.startState.field(quotesField);
	let blocked = false;
	tr.changes.iterChangedRanges((fromA, toA) => {
		for (const q of quotes) {
			const overlaps = fromA < q.to && toA > q.from;
			const covers = fromA <= q.from && toA >= q.to;
			if (overlaps && !covers) blocked = true;
		}
	});
	return blocked ? [] : tr;
});

/** Lets undo and redo bring quotes back along with their text. */
const invertQuotes = invertedEffects.of((tr) => {
	const before = tr.startState.field(quotesField);
	const after = tr.state.field(quotesField);
	if (before === after) return [];
	const effects: StateEffect<unknown>[] = [];
	for (const q of before) {
		const now = after.find((a) => a.id === q.id);
		if (!now) effects.push(addQuote.of(q));
		else if (now.start !== q.start || now.end !== q.end) {
			effects.push(setQuote.of(q));
		}
	}
	for (const a of after) {
		if (!before.some((q) => q.id === a.id)) effects.push(removeQuote.of(a.id));
	}
	return effects;
});

export function quotes(initial: readonly EditorQuote[]): Extension {
	return [
		quotesField.init(() => initial),
		quoteDecorations,
		protectQuotes,
		invertQuotes,
		EditorView.baseTheme({
			".cm-quote": {
				backgroundColor: "#ccfbf1",
				borderBottom: "2px solid #14b8a6",
				cursor: "pointer",
			},
			".cm-quote-unknown": {
				backgroundColor: "#fef3c7",
				borderBottomColor: "#f59e0b",
			},
			".cm-quote-checking": { backgroundColor: "#f5f5f4", opacity: "0.7" },
			".cm-quote-mismatch": {
				backgroundColor: "#fee2e2",
				borderBottomColor: "#dc2626",
			},
		}),
	];
}

/**
 * The quotes a verified paste becomes. Only sources that were found count:
 * a quote needs a signed original to be checked against. One source: the
 * paste from its first watermarked span to its last quotes it, and text
 * around that is plain. Several: each source's spans become their own
 * quotes, and the rest of the paste is plain text. Spans that can't be
 * located leave the whole paste quoting the first source.
 */
export function resolvePaste(
	quote: EditorQuote,
	verified: VerifiedSource[],
): EditorQuote[] {
	const settled = { ...quote, checking: undefined };
	const sources = verified.filter((s) => s.status === "found");
	const [first] = sources;
	if (!first) return [settled];
	const sourced = {
		...settled,
		manifestId: first.manifestId,
		title: first.title ?? null,
	};

	const found: { at: number; text: string; source: VerifiedSource }[] = [];
	for (const source of sources) {
		for (const span of source.spans) {
			const text = stripWatermark(span.text).trim();
			const at = text ? quote.text.indexOf(text) : -1;
			if (at >= 0) found.push({ at, text, source });
		}
	}
	found.sort((a, b) => a.at - b.at);

	if (sources.length === 1) {
		const start = found[0]?.at;
		const end = Math.max(...found.map((f) => f.at + f.text.length));
		if (start === undefined) return [sourced];
		const text = quote.text.slice(start, end);
		return [
			{
				...sourced,
				id: crypto.randomUUID(),
				from: quote.from + start,
				to: quote.from + end,
				text,
				start: 0,
				end: text.length,
			},
		];
	}

	const result: EditorQuote[] = [];
	let end = 0;
	for (const f of found) {
		if (f.at < end) continue;
		result.push({
			id: crypto.randomUUID(),
			from: quote.from + f.at,
			to: quote.from + f.at + f.text.length,
			text: f.text,
			start: 0,
			end: f.text.length,
			manifestId: f.source.manifestId,
			title: f.source.title ?? null,
		});
		end = f.at + f.text.length;
	}
	return result.length > 0 ? result : [sourced];
}
