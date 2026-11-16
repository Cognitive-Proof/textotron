"use client";

import { useRouter } from "next/navigation";

import type { DocumentKind } from "~/lib/document";
import { api } from "~/trpc/react";

export function NewTextButton() {
	const router = useRouter();
	const create = api.document.create.useMutation({
		onSuccess: ({ id }) => router.push(`/dashboard/texts/${id}`),
	});
	const start = (kind: DocumentKind) => create.mutate({ kind });

	return (
		<div className="flex gap-2">
			<button
				className="rounded-md border border-stone-300 bg-white px-4 py-2 text-sm hover:border-stone-400 disabled:opacity-50"
				disabled={create.isPending}
				onClick={() => start("skill")}
				type="button"
			>
				New skill
			</button>
			<button
				className="bg-ink rounded-md px-4 py-2 text-sm text-white hover:bg-stone-700 disabled:opacity-50"
				disabled={create.isPending}
				onClick={() => start("text")}
				type="button"
			>
				New text
			</button>
		</div>
	);
}
