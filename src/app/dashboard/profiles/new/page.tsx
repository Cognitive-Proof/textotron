import { emptyProfile } from "~/lib/profile";
import { getSession } from "~/server/better-auth/server";
import { ProfileForm } from "../_components/profile-form";

export default async function NewProfilePage() {
	const session = await getSession();
	return (
		<div>
			<h1 className="mb-6 text-2xl font-bold">New profile</h1>
			<ProfileForm initial={emptyProfile(session?.user.name ?? "")} />
		</div>
	);
}
