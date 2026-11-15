"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import MarkdownEncoder from "react-markdown-encoder";
import remarkGfm from "remark-gfm";

import { SourceCard, type VerifiedSource } from "~/app/_components/source-card";
import {
	DIGITAL_SOURCE_TYPES,
	type DocumentInput,
	documentInputSchema,
	hasWatermarkCharacters,
	type Ingredient,
	MIN_SIGNABLE_CHARS,
	RELATIONSHIP_LABELS,
} from "~/lib/document";
import { api } from "~/trpc/react";

const field =
	"w-full rounded-md border border-stone-300 bg-white px-3 py-2 focus:border-accent focus:outline-none";

export function Editor({
	document: initial,
	profiles,
}: {
	document: DocumentInput & { id: string };
	profiles: { id: string; displayName: string }[];
}) {
	const router = useRouter();
	const { id, ...initialInput } = initial;
	const [doc, setDoc] = useState<DocumentInput>(initialInput);
	const [dirty, setDirty] = useState(false);
	const [error, setError] = useState<string | null>(null);
	const [pasted, setPasted] = useState<VerifiedSource[] | null>(null);
	const [tab, setTab] = useState<"write" | "preview">("write");

	const save = api.document.update.useMutation();
	const sign = api.document.sign.useMutation();
	const remove = api.document.delete.useMutation({
		onSuccess: () => {
			router.push("/dashboard");
			router.refresh();
		},
	});
	const verify = api.verify.text.useMutation({
		onSuccess: (result) =>
			setPasted(result.sources.length > 0 ? result.sources : null),
	});

	function change<K extends keyof DocumentInput>(
		key: K,
		value: DocumentInput[K],
	) {
		setDoc((d) => ({ ...d, [key]: value }));
		setDirty(true);
	}

	async function persist(): Promise<boolean> {
		const parsed = documentInputSchema.safeParse(doc);
		if (!parsed.success) {
			setError(parsed.error.issues[0]?.message ?? "Check the text.");
			return false;
		}
		setError(null);
		try {
			await save.mutateAsync({ id, document: parsed.data });
			setDirty(false);
			return true;
		} catch (e) {
			setError(e instanceof Error ? e.message : "Saving failed.");
			return false;
		}
	}

	async function signText() {
		if (!(await persist())) return;
		try {
			await sign.mutateAsync({ id });
			router.refresh();
		} catch (e) {
			setError(e instanceof Error ? e.message : "Signing failed.");
		}
	}

	function addIngredient(source: VerifiedSource) {
		if (doc.ingredients.some((i) => i.manifestId === source.manifestId)) return;
		change("ingredients", [
			...doc.ingredients,
			{
				manifestId: source.manifestId,
				title: source.title ?? source.manifestId,
				relationship: "componentOf",
			},
		]);
	}

	function updateIngredient(index: number, update: Partial<Ingredient>) {
		change(
			"ingredients",
			doc.ingredients.map((i, n) => (n === index ? { ...i, ...update } : i)),
		);
	}

	const length = [...doc.source].length;
	const busy = save.isPending || sign.isPending || remove.isPending;

	return (
		<div className="grid gap-8 lg:grid-cols-[1fr_20rem]">
			<div className="min-w-0">
				<input
					aria-label="Title"
					className="w-full bg-transparent text-3xl font-bold focus:outline-none"
					onChange={(e) => change("title", e.target.value)}
					placeholder="Untitled"
					value={doc.title}
				/>

				<div className="mt-4 flex gap-1 border-b border-stone-200 text-sm">
					{(["write", "preview"] as const).map((t) => (
						<button
							className={`-mb-px border-b-2 px-3 py-2 ${tab === t ? "border-accent font-semibold" : "border-transparent text-stone-500"}`}
							key={t}
							onClick={() => setTab(t)}
							type="button"
						>
							{t === "write" ? "Write" : "Preview"}
						</button>
					))}
				</div>

				<div className="mt-4 grid gap-6 xl:grid-cols-2">
					<textarea
						aria-label="Text"
						className={`${tab === "write" ? "block" : "hidden"} focus:border-accent min-h-[60vh] w-full resize-y rounded-md border border-stone-300 bg-white p-4 font-mono text-sm leading-relaxed focus:outline-none xl:block`}
						onChange={(e) => change("source", e.target.value)}
						onPaste={(e) => {
							const text = e.clipboardData.getData("text");
							if (hasWatermarkCharacters(text)) verify.mutate({ text });
						}}
						placeholder="Write in Markdown…"
						value={doc.source}
					/>
					<div
						className={`${tab === "preview" ? "block" : "hidden"} prose-text min-h-[60vh] rounded-md border border-stone-200 bg-white p-6 xl:block`}
					>
						{doc.source.trim() ? (
							<MarkdownEncoder remarkPlugins={[remarkGfm]}>
								{doc.source}
							</MarkdownEncoder>
						) : (
							<p className="text-stone-400">The preview appears here.</p>
						)}
					</div>
				</div>
			</div>

			<aside className="space-y-6">
				<div className="space-y-2">
					<button
						className="bg-accent w-full rounded-md px-4 py-2 font-medium text-white hover:bg-teal-800 disabled:opacity-50"
						disabled={busy || length < MIN_SIGNABLE_CHARS}
						onClick={signText}
						type="button"
					>
						{sign.isPending ? "Signing…" : "Sign and publish"}
					</button>
					<button
						className="w-full rounded-md border border-stone-300 bg-white px-4 py-2 hover:border-stone-400 disabled:opacity-50"
						disabled={busy || !dirty}
						onClick={persist}
						type="button"
					>
						{save.isPending ? "Saving…" : dirty ? "Save draft" : "Saved"}
					</button>
					{length < MIN_SIGNABLE_CHARS && (
						<p className="text-xs text-stone-500">
							Write at least {MIN_SIGNABLE_CHARS} characters to sign.
						</p>
					)}
					{error && <p className="text-sm text-red-700">{error}</p>}
				</div>

				<label className="block">
					<span className="text-sm">Sign as</span>
					<select
						className={field}
						onChange={(e) => change("profileId", e.target.value || null)}
						value={doc.profileId ?? ""}
					>
						<option value="">No profile</option>
						{profiles.map((p) => (
							<option key={p.id} value={p.id}>
								{p.displayName}
							</option>
						))}
					</select>
				</label>

				<label className="block">
					<span className="text-sm">How was it made?</span>
					<select
						className={field}
						onChange={(e) => change("digitalSourceType", e.target.value)}
						value={doc.digitalSourceType}
					>
						{DIGITAL_SOURCE_TYPES.map((t) => (
							<option key={t.value} value={t.value}>
								{t.label}
							</option>
						))}
					</select>
				</label>

				<section>
					<h2 className="text-sm font-semibold">Ingredients</h2>
					<p className="text-xs text-stone-500">
						Signed texts this one uses. Paste a quote from a signed page to add
						it.
					</p>
					{doc.ingredients.length > 0 && (
						<ul className="mt-2 space-y-2">
							{doc.ingredients.map((ingredient, index) => (
								<li
									className="rounded-md border border-stone-200 bg-white p-2 text-sm"
									key={ingredient.manifestId}
								>
									<p className="font-medium">{ingredient.title}</p>
									<select
										aria-label="Relationship"
										className="mt-1 w-full rounded border border-stone-300 bg-white px-2 py-1 text-xs"
										disabled={ingredient.relationship === "parentOf"}
										onChange={(e) =>
											updateIngredient(index, {
												relationship: e.target
													.value as Ingredient["relationship"],
											})
										}
										value={ingredient.relationship}
									>
										{(ingredient.relationship === "parentOf"
											? (["parentOf"] as const)
											: (["componentOf", "inputTo"] as const)
										).map((r) => (
											<option key={r} value={r}>
												{RELATIONSHIP_LABELS[r]}
											</option>
										))}
									</select>
									<button
										className="mt-1 text-xs text-stone-500 hover:text-red-700"
										onClick={() =>
											change(
												"ingredients",
												doc.ingredients.filter((_, n) => n !== index),
											)
										}
										type="button"
									>
										Remove
									</button>
								</li>
							))}
						</ul>
					)}
				</section>

				{verify.isPending && (
					<p className="text-sm text-stone-500">Checking the pasted text…</p>
				)}
				{verify.error && (
					<p className="text-sm text-red-700">{verify.error.message}</p>
				)}
				{pasted && (
					<section className="space-y-3">
						<div className="flex items-center justify-between">
							<h2 className="text-sm font-semibold">
								Your paste quotes {pasted.length} signed text
								{pasted.length === 1 ? "" : "s"}
							</h2>
							<button
								className="text-xs text-stone-500"
								onClick={() => setPasted(null)}
								type="button"
							>
								Dismiss
							</button>
						</div>
						{pasted.map((source) => {
							const added = doc.ingredients.some(
								(i) => i.manifestId === source.manifestId,
							);
							return (
								<SourceCard
									action={
										source.status === "found" && (
											<button
												className="bg-ink rounded-md px-2 py-1 text-xs text-white disabled:opacity-50"
												disabled={added}
												onClick={() => addIngredient(source)}
												type="button"
											>
												{added ? "Added" : "Add as ingredient"}
											</button>
										)
									}
									key={source.manifestId}
									source={source}
								/>
							);
						})}
					</section>
				)}

				<button
					className="text-sm text-red-700 hover:underline disabled:opacity-50"
					disabled={busy}
					onClick={() => {
						if (confirm("Delete this draft?")) remove.mutate({ id });
					}}
					type="button"
				>
					Delete draft
				</button>
			</aside>
		</div>
	);
}
