import Link from "next/link";

import { CREATOR_ROLE_LABELS, type CreatorRole } from "~/lib/profile";
import { api } from "~/trpc/server";

export default async function ProfilesPage() {
	const profiles = await api.profile.list();
	return (
		<div>
			<div className="flex items-center justify-between">
				<h1 className="text-2xl font-bold">Profiles</h1>
				<Link
					className="bg-ink rounded-md px-4 py-2 text-sm text-white hover:bg-stone-700"
					href="/dashboard/profiles/new"
				>
					New profile
				</Link>
			</div>
			<p className="mt-2 max-w-2xl text-stone-600">
				A profile is who you sign as: your name, roles, declared identities and
				AI training preferences.
			</p>
			{profiles.length === 0 ? (
				<p className="mt-8 rounded-lg border border-dashed border-stone-300 p-8 text-center text-stone-600">
					No profiles yet. Create one so your texts carry your identity.
				</p>
			) : (
				<ul className="mt-6 grid gap-3 sm:grid-cols-2">
					{profiles.map((profile) => (
						<li key={profile.id}>
							<Link
								className="hover:border-accent block rounded-lg border border-stone-200 bg-white p-4"
								href={`/dashboard/profiles/${profile.id}`}
							>
								<p className="font-semibold">{profile.displayName}</p>
								<p className="text-sm text-stone-600">
									{profile.defaultRoles
										.map((r) => CREATOR_ROLE_LABELS[r as CreatorRole] ?? r)
										.join(", ") || "No roles"}
									{" · "}
									{profile.verifiedIdentities.length} identit
									{profile.verifiedIdentities.length === 1 ? "y" : "ies"}
								</p>
							</Link>
						</li>
					))}
				</ul>
			)}
		</div>
	);
}
