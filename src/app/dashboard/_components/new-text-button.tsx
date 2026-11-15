"use client";

import { useRouter } from "next/navigation";

import { api } from "~/trpc/react";

export function NewTextButton() {
	const router = useRouter();
	const create = api.document.create.useMutation({
		onSuccess: ({ id }) => router.push(`/dashboard/texts/${id}`),
	});
	return (
		<button
			className="bg-ink rounded-md px-4 py-2 text-sm text-white hover:bg-stone-700 disabled:opacity-50"
			disabled={create.isPending}
			onClick={() => create.mutate()}
			type="button"
		>
			New text
		</button>
	);
}
