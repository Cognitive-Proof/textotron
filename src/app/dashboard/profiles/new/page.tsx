import { emptyProfile } from "~/lib/profile";
import { getSession } from "~/server/better-auth/server";
import { api } from "~/trpc/server";
import { ProfileForm } from "../_components/profile-form";

export default async function NewProfilePage() {
	const [session, github] = await Promise.all([
		getSession(),
		api.profile.githubIdentity(),
	]);
	return (
		<div>
			<h1 className="mb-6 text-2xl font-bold">New profile</h1>
			<ProfileForm
				github={github}
				initial={emptyProfile(session?.user.name ?? "")}
			/>
		</div>
	);
}
