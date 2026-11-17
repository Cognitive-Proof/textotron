"use client";

import { TRPCClientError } from "@trpc/client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import MarkdownEncoder from "react-markdown-encoder";
import remarkGfm from "remark-gfm";

import { SourceCard, type VerifiedSource } from "~/app/_components/source-card";
import {
	DIGITAL_SOURCE_TYPES,
	type DocumentInput,
	type DocumentKind,
	documentInputSchema,
	type Ingredient,
	MIN_SIGNABLE_CHARS,
	parseSkillMd,
	RELATIONSHIP_LABELS,
	type SkillFile,
	skillMdProblem,
	unsourcedQuotesProblem,
} from "~/lib/document";
import { api } from "~/trpc/react";
import { SourceEditor } from "./source-editor";

const field =
	"w-full rounded-md border border-stone-300 bg-white px-3 py-2 focus:border-accent focus:outline-none";

export function Editor({
	kind,
	document: initial,
	profiles,
}: {
	kind: DocumentKind;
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
	const [mismatchedQuoteId, setMismatchedQuoteId] = useState<string | null>(
		null,
	);

	const save = api.document.update.useMutation();
	const sign = api.document.sign.useMutation();
	const remove = api.document.delete.useMutation({
		onSuccess: () => {
			router.push("/dashboard");
			router.refresh();
		},
	});
	const verify = api.verify.text.useMutation();

	/** Checks a watermarked paste, and adds the texts it quotes as ingredients. */
	async function verifyPaste(text: string): Promise<VerifiedSource[]> {
		const { sources } = await verify.mutateAsync({ text });
		setPasted(sources.length > 0 ? sources : null);
		for (const source of sources) {
			if (source.status === "found") addIngredient(source);
		}
		return sources;
	}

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
		setMismatchedQuoteId(null);
		try {
			await sign.mutateAsync({ id });
			router.refresh();
		} catch (e) {
			setError(e instanceof Error ? e.message : "Signing failed.");
			if (e instanceof TRPCClientError) {
				const data = e.data as { quoteId?: string | null } | undefined;
				setMismatchedQuoteId(data?.quoteId ?? null);
			}
		}
	}

	function addIngredient(source: VerifiedSource) {
		// Called after an await too, so it reads the latest ingredients.
		setDoc((d) =>
			d.ingredients.some((i) => i.manifestId === source.manifestId)
				? d
				: {
						...d,
						ingredients: [
							...d.ingredients,
							{
								manifestId: source.manifestId,
								title: source.title ?? source.manifestId,
								relationship: "componentOf",
							},
						],
					},
		);
		setDirty(true);
	}

	function updateIngredient(index: number, update: Partial<Ingredient>) {
		change(
			"ingredients",
			doc.ingredients.map((i, n) => (n === index ? { ...i, ...update } : i)),
		);
	}

	function updateFile(index: number, update: Partial<SkillFile>) {
		change(
			"files",
			doc.files.map((f, n) => (n === index ? { ...f, ...update } : f)),
		);
	}

	const isSkill = kind === "skill";
	const length = [...doc.source].length;
	const unsourced = doc.quotes.filter((q) => !q.manifestId).length;
	const signProblem = isSkill
		? skillMdProblem(doc.source)
		: length < MIN_SIGNABLE_CHARS
			? `Write at least ${MIN_SIGNABLE_CHARS} characters to sign.`
			: unsourced > 0
				? unsourcedQuotesProblem(unsourced)
				: null;
	const skill = isSkill ? parseSkillMd(doc.source) : null;
	const busy = save.isPending || sign.isPending || remove.isPending;

	return (
		<div className="grid gap-8 lg:grid-cols-[1fr_20rem]">
			<div className="min-w-0">
				<input
					aria-label="Title"
					className="w-full bg-transparent text-3xl font-bold focus:outline-none"
					onChange={(e) => change("title", e.target.value)}
					placeholder={isSkill ? "Untitled skill" : "Untitled"}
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
							{t === "write" ? (isSkill ? "SKILL.md" : "Write") : "Preview"}
						</button>
					))}
				</div>

				<div className="mt-4 grid gap-6 xl:grid-cols-2">
					<SourceEditor
						className={`${tab === "write" ? "block" : "hidden"} focus-within:border-accent min-h-[60vh] w-full rounded-md border border-stone-300 bg-white font-mono text-sm leading-relaxed xl:block`}
						initialQuotes={initial.quotes}
						label={isSkill ? "SKILL.md" : "Text"}
						mismatchedQuoteId={mismatchedQuoteId}
						onChange={(source, quotes) => {
							setDoc((d) => ({ ...d, source, quotes }));
							setDirty(true);
						}}
						placeholder={
							isSkill ? "SKILL.md, with front matter…" : "Write in Markdown…"
						}
						spellCheck={!isSkill}
						value={initial.source}
						verifyPaste={isSkill ? undefined : verifyPaste}
					/>
					<div
						className={`${tab === "preview" ? "block" : "hidden"} prose-text min-h-[60vh] rounded-md border border-stone-200 bg-white p-6 xl:block`}
					>
						{skill && (
							<div className="not-prose mb-4 rounded-md bg-stone-50 p-3 font-sans text-sm">
								<p className="font-mono font-semibold">
									{skill.fields.name ?? "(no name)"}
								</p>
								<p className="text-stone-600">
									{skill.fields.description ?? "(no description)"}
								</p>
							</div>
						)}
						{doc.source.trim() ? (
							<MarkdownEncoder remarkPlugins={[remarkGfm]}>
								{skill ? skill.body : doc.source}
							</MarkdownEncoder>
						) : (
							<p className="text-stone-400">The preview appears here.</p>
						)}
					</div>
				</div>

				{isSkill && (
					<section className="mt-8">
						<div className="flex items-center justify-between">
							<h2 className="font-semibold">Other files</h2>
							<button
								className="rounded-md border border-stone-300 px-3 py-1 text-sm hover:border-stone-400"
								onClick={() =>
									change("files", [
										...doc.files,
										{
											path: `scripts/file${doc.files.length + 1}.py`,
											content: "",
										},
									])
								}
								type="button"
							>
								Add file
							</button>
						</div>
						<p className="mt-1 text-sm text-stone-600">
							Scripts, references and other files in the skill directory.
							Signing records a digest of all of them in SKILL.md, so any later
							change shows.
						</p>
						<div className="mt-3 space-y-3">
							{doc.files.map((file, index) => (
								<div
									className="rounded-md border border-stone-200 bg-white p-3"
									// biome-ignore lint/suspicious/noArrayIndexKey: paths change as you type, so they can't be keys.
									key={index}
								>
									<div className="flex gap-2">
										<input
											aria-label="File path"
											className={`${field} font-mono text-sm`}
											onChange={(e) =>
												updateFile(index, { path: e.target.value })
											}
											placeholder="scripts/run.py"
											value={file.path}
										/>
										<button
											className="rounded-md px-2 text-sm text-stone-500 hover:text-red-700"
											onClick={() =>
												change(
													"files",
													doc.files.filter((_, n) => n !== index),
												)
											}
											type="button"
										>
											Remove
										</button>
									</div>
									<textarea
										aria-label={`Contents of ${file.path}`}
										className="focus:border-accent mt-2 min-h-32 w-full resize-y rounded-md border border-stone-300 p-3 font-mono text-sm focus:outline-none"
										onChange={(e) =>
											updateFile(index, { content: e.target.value })
										}
										spellCheck={false}
										value={file.content}
									/>
								</div>
							))}
						</div>
					</section>
				)}
			</div>

			<aside className="space-y-6">
				<div className="space-y-2">
					<button
						className="bg-accent w-full rounded-md px-4 py-2 font-medium text-white hover:bg-teal-800 disabled:opacity-50"
						disabled={busy || signProblem !== null}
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
					{signProblem && (
						<p className="text-xs text-stone-500">{signProblem}</p>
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

				{!isSkill && (
					<section>
						<h2 className="text-sm font-semibold">Ingredients</h2>
						<p className="text-xs text-stone-500">
							Signed texts this one uses. Pasting a quote from a signed page
							adds it.
						</p>
						{doc.ingredients.length > 0 && (
							<ul className="mt-2 space-y-2">
								{doc.ingredients.map((ingredient, index) => {
									const quotes = doc.quotes.filter(
										(q) => q.manifestId === ingredient.manifestId,
									).length;
									// Quotes are what make a text quoted in this one.
									const locked =
										ingredient.relationship === "parentOf" || quotes > 0;
									return (
										<li
											className="rounded-md border border-stone-200 bg-white p-2 text-sm"
											key={ingredient.manifestId}
										>
											<p className="font-medium">{ingredient.title}</p>
											{quotes > 0 && (
												<p className="text-xs text-teal-800">
													Quoted {quotes === 1 ? "once" : `${quotes} times`}
												</p>
											)}
											<select
												aria-label="Relationship"
												className="mt-1 w-full rounded border border-stone-300 bg-white px-2 py-1 text-xs"
												disabled={locked}
												onChange={(e) =>
													updateIngredient(index, {
														relationship: e.target
															.value as Ingredient["relationship"],
													})
												}
												value={
													quotes > 0 && ingredient.relationship !== "parentOf"
														? "componentOf"
														: ingredient.relationship
												}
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
											{quotes > 0 ? (
												<p className="mt-1 text-xs text-stone-500">
													Delete its quotes to remove it.
												</p>
											) : (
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
											)}
										</li>
									);
								})}
							</ul>
						)}
					</section>
				)}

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
