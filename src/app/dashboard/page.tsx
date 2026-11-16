import Link from "next/link";

import { api } from "~/trpc/server";
import { NewTextButton } from "./_components/new-text-button";

export default async function TextsPage() {
	const [texts, profiles] = await Promise.all([
		api.document.list(),
		api.profile.list(),
	]);

	return (
		<div>
			<div className="flex items-center justify-between">
				<h1 className="text-2xl font-bold">Texts</h1>
				<NewTextButton />
			</div>

			{profiles.length === 0 && (
				<p className="mt-4 rounded-md border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900">
					You don&apos;t have a profile yet, so texts would be signed without
					your name or AI training preferences.{" "}
					<Link className="underline" href="/dashboard/profiles/new">
						Create a profile
					</Link>
				</p>
			)}

			{texts.length === 0 ? (
				<p className="mt-8 rounded-lg border border-dashed border-stone-300 p-8 text-center text-stone-600">
					Nothing here yet. Start a new text.
				</p>
			) : (
				<ul className="mt-6 divide-y divide-stone-200 rounded-lg border border-stone-200 bg-white">
					{texts.map((text) => (
						<li key={text.id}>
							<Link
								className="flex items-center justify-between px-4 py-3 hover:bg-stone-50"
								href={`/dashboard/texts/${text.id}`}
							>
								<span className="font-medium">
									{text.title || "Untitled"}
									{text.kind === "skill" && (
										<span className="ml-2 rounded bg-stone-100 px-1.5 py-0.5 font-mono text-xs text-stone-600">
											skill
										</span>
									)}
								</span>
								<span className="text-sm text-stone-500">
									{text.signedAt ? (
										<span className="bg-accent-soft rounded px-2 py-0.5 text-teal-900">
											Signed {text.signedAt.toLocaleDateString()}
										</span>
									) : (
										`Draft · ${text.updatedAt.toLocaleDateString()}`
									)}
								</span>
							</Link>
						</li>
					))}
				</ul>
			)}
		</div>
	);
}
