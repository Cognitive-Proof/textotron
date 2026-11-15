import { TRPCError } from "@trpc/server";
import { notFound } from "next/navigation";

import { api } from "~/trpc/server";
import { Editor } from "./editor";
import { SignedText } from "./signed-text";

export default async function TextPage({
	params,
}: {
	params: Promise<{ id: string }>;
}) {
	const { id } = await params;
	const document = await api.document.byId({ id }).catch((error: unknown) => {
		if (error instanceof TRPCError && error.code === "NOT_FOUND") notFound();
		throw error;
	});

	if (document.manifestId && document.signedText) {
		return (
			<SignedText
				document={{
					id: document.id,
					title: document.title,
					signedText: document.signedText,
					manifestId: document.manifestId,
					manifestUrl: document.manifestUrl,
					originalUrl: document.originalUrl,
					signedAt: document.signedAt,
					ingredients: document.ingredients,
				}}
			/>
		);
	}

	const profiles = await api.profile.list();
	return (
		<Editor
			document={{
				id: document.id,
				title: document.title,
				format: document.format === "text" ? "text" : "markdown",
				source: document.source,
				digitalSourceType: document.digitalSourceType,
				profileId: document.profileId,
				ingredients: document.ingredients.map((i) => ({
					manifestId: i.manifestId,
					title: i.title,
					relationship: i.relationship as
						| "parentOf"
						| "componentOf"
						| "inputTo",
				})),
			}}
			profiles={profiles.map((p) => ({ id: p.id, displayName: p.displayName }))}
		/>
	);
}
