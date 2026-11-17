import type {
	Emphasis,
	InlineCode,
	Parent,
	PhrasingContent,
	Root,
	Text,
} from "mdast";

import { utf16Offsets } from "~/lib/document";

/** A signed quote: characters [start, end) of the signed text quote a source. */
export interface QuoteRange {
	id: string;
	manifestId: string;
	start: number;
	end: number;
}

/**
 * Wraps each quote's text in a `q` element, tagged with `data-quote` (the
 * quote's id) and `data-source` (the quoted text's manifest id). `markdown`
 * must be the exact text being rendered, since the quotes are offsets into
 * it. A quote that crosses formatting or paragraphs becomes several `q`
 * elements: the first has `data-first`, the last `data-last`.
 */
export function remarkQuotes({
	markdown,
	quotes,
}: {
	markdown: string;
	quotes: QuoteRange[];
}) {
	const offsets = utf16Offsets(markdown);
	const ranges = quotes
		.flatMap((q) => {
			const from = offsets[q.start];
			const to = offsets[q.end];
			return from === undefined || to === undefined || from >= to
				? []
				: [{ ...q, from, to }];
		})
		.sort((a, b) => a.from - b.from);

	return (tree: Root) => {
		if (ranges.length === 0) return;
		const pieces = new Map<string, Emphasis[]>();
		wrap(tree, markdown, ranges, pieces);
		for (const [, list] of pieces) {
			const first = list[0];
			const last = list.at(-1);
			if (first?.data?.hProperties) first.data.hProperties.dataFirst = "";
			if (last?.data?.hProperties) last.data.hProperties.dataLast = "";
		}
	};
}

type Range = QuoteRange & { from: number; to: number };

function wrap(
	node: Parent,
	markdown: string,
	ranges: Range[],
	pieces: Map<string, Emphasis[]>,
) {
	const children: typeof node.children = [];
	for (const child of node.children) {
		if (child.type === "text" || child.type === "inlineCode") {
			children.push(...split(child, markdown, ranges, pieces));
		} else {
			if ("children" in child) wrap(child, markdown, ranges, pieces);
			children.push(child);
		}
	}
	node.children = children;
}

/**
 * A text node, split where quotes start and end inside it. Inline code is
 * wrapped whole.
 */
function split(
	node: Text | InlineCode,
	markdown: string,
	ranges: Range[],
	pieces: Map<string, Emphasis[]>,
): PhrasingContent[] {
	const nodeFrom = node.position?.start.offset;
	const nodeTo = node.position?.end.offset;
	if (nodeFrom === undefined || nodeTo === undefined) return [node];
	const overlapping = ranges.filter((r) => r.from < nodeTo && r.to > nodeFrom);
	const [firstRange] = overlapping;
	if (!firstRange) return [node];

	const positions =
		node.type === "text"
			? align(node.value, markdown.slice(nodeFrom, nodeTo))
			: null;
	if (!positions) return [quoteNode(firstRange, [node], pieces)];
	// The first character of the value at or after a source offset.
	const at = (offset: number) => {
		const index = positions.findIndex((p) => p >= offset - nodeFrom);
		return index === -1 ? node.value.length : index;
	};

	const result: PhrasingContent[] = [];
	let done = 0;
	for (const range of overlapping) {
		const from = Math.max(at(range.from), done);
		const to = at(range.to);
		if (to <= from) continue;
		if (from > done) {
			result.push({ type: "text", value: node.value.slice(done, from) });
		}
		result.push(
			quoteNode(
				range,
				[{ type: "text", value: node.value.slice(from, to) }],
				pieces,
			),
		);
		done = to;
	}
	if (done < node.value.length) {
		result.push({ type: "text", value: node.value.slice(done) });
	}
	return result;
}

/**
 * Where each character of a text node's value sits in its source: the
 * value is the source minus escapes' backslashes and with character
 * references decoded, so each value character is matched to the next
 * source character equal to it. Null when they don't line up that way.
 */
function align(value: string, source: string): number[] | null {
	const positions: number[] = [];
	let s = 0;
	for (let v = 0; v < value.length; v++) {
		while (s < source.length && source[s] !== value[v]) s++;
		if (s === source.length) return null;
		positions.push(s++);
	}
	return positions;
}

function quoteNode(
	range: Range,
	children: PhrasingContent[],
	pieces: Map<string, Emphasis[]>,
): Emphasis {
	// An emphasis node renamed to `q`, so mdast-util-to-hast renders it
	// without a custom handler.
	const node: Emphasis = {
		type: "emphasis",
		children,
		data: {
			hName: "q",
			hProperties: { dataQuote: range.id, dataSource: range.manifestId },
		},
	};
	const list = pieces.get(range.id) ?? [];
	list.push(node);
	pieces.set(range.id, list);
	return node;
}
