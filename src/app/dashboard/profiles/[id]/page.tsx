import { TRPCError } from "@trpc/server";
import { notFound } from "next/navigation";

import { defaultTraining, profileInputSchema } from "~/lib/profile";
import { api } from "~/trpc/server";
import { ProfileForm } from "../_components/profile-form";

export default async function EditProfilePage({
	params,
}: {
	params: Promise<{ id: string }>;
}) {
	const { id } = await params;
	const [profile, github] = await Promise.all([
		api.profile.byId({ id }).catch((error: unknown) => {
			if (error instanceof TRPCError && error.code === "NOT_FOUND") notFound();
			throw error;
		}),
		api.profile.githubIdentity(),
	]);

	// Fill in any training categories added since the profile was saved.
	const training = defaultTraining().map(
		(d) => profile.training.find((t) => t.category === d.category) ?? d,
	);
	const initial = profileInputSchema.parse({ ...profile, training });

	return (
		<div>
			<h1 className="mb-6 text-2xl font-bold">{profile.displayName}</h1>
			<ProfileForm github={github} id={id} initial={initial} />
		</div>
	);
}
