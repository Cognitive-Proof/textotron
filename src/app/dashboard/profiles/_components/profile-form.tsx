"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

import {
	CREATOR_ROLE_LABELS,
	CREATOR_ROLES,
	type ProfileInput,
	profileInputSchema,
	TRAINING_CATEGORY_LABELS,
	TRAINING_USE_LABELS,
	TRAINING_USE_VALUES,
} from "~/lib/profile";
import { api } from "~/trpc/react";

const input =
	"w-full rounded-md border border-stone-300 bg-white px-3 py-2 focus:border-accent focus:outline-none";

export function ProfileForm({
	id,
	initial,
	github,
}: {
	id?: string;
	initial: ProfileInput;
	/** The verified GitHub account texts are signed with, if any. */
	github: { login: string; url: string } | null;
}) {
	const router = useRouter();
	const utils = api.useUtils();
	const [profile, setProfile] = useState(initial);
	const [error, setError] = useState<string | null>(null);

	const onSaved = async () => {
		await utils.profile.invalidate();
		router.push("/dashboard/profiles");
		router.refresh();
	};
	const create = api.profile.create.useMutation({ onSuccess: onSaved });
	const update = api.profile.update.useMutation({ onSuccess: onSaved });
	const remove = api.profile.delete.useMutation({ onSuccess: onSaved });
	const pending = create.isPending || update.isPending || remove.isPending;

	function set<K extends keyof ProfileInput>(key: K, value: ProfileInput[K]) {
		setProfile((p) => ({ ...p, [key]: value }));
	}

	function submit(event: React.FormEvent) {
		event.preventDefault();
		const parsed = profileInputSchema.safeParse(profile);
		if (!parsed.success) {
			setError(parsed.error.issues[0]?.message ?? "Check the form.");
			return;
		}
		setError(null);
		if (id) update.mutate({ id, profile: parsed.data });
		else create.mutate(parsed.data);
	}

	const serverError = create.error ?? update.error ?? remove.error;

	return (
		<form className="max-w-2xl space-y-8" onSubmit={submit}>
			<section className="space-y-3">
				<div className="flex gap-4">
					{(["person", "organization"] as const).map((kind) => (
						<label className="flex items-center gap-2" key={kind}>
							<input
								checked={profile.kind === kind}
								name="kind"
								onChange={() => set("kind", kind)}
								type="radio"
							/>
							{kind === "person" ? "Person" : "Organization"}
						</label>
					))}
				</div>
				<label className="block">
					<span className="text-sm">Display name</span>
					<input
						className={input}
						onChange={(e) => set("displayName", e.target.value)}
						required
						value={profile.displayName}
					/>
				</label>
				<label className="block">
					<span className="text-sm">Website (optional)</span>
					<input
						className={input}
						onChange={(e) => set("website", e.target.value)}
						placeholder="https://"
						type="url"
						value={profile.website}
					/>
				</label>
			</section>

			<section>
				<h2 className="font-semibold">Roles</h2>
				<p className="text-sm text-stone-600">
					Recorded in the CAWG identity assertion when you sign.
				</p>
				<div className="mt-2 flex flex-wrap gap-x-4 gap-y-2">
					{CREATOR_ROLES.map((role) => (
						<label className="flex items-center gap-2" key={role}>
							<input
								checked={profile.defaultRoles.includes(role)}
								onChange={(e) =>
									set(
										"defaultRoles",
										e.target.checked
											? [...profile.defaultRoles, role]
											: profile.defaultRoles.filter((r) => r !== role),
									)
								}
								type="checkbox"
							/>
							{CREATOR_ROLE_LABELS[role]}
						</label>
					))}
				</div>
			</section>

			<section>
				<h2 className="font-semibold">Identity</h2>
				{github ? (
					<p className="mt-1 text-sm text-stone-600">
						Texts are signed with a CAWG identity naming you as{" "}
						<a className="text-accent underline" href={github.url}>
							@{github.login}
						</a>{" "}
						on GitHub, under the display name above. GitHub verified the account
						when you signed in, and Textotron checks it again each time you
						sign.
					</p>
				) : (
					<p className="mt-1 text-sm text-stone-600">
						Sign in with GitHub to sign texts with a verified CAWG identity.
						Without one, texts are signed without a CAWG identity.
					</p>
				)}
			</section>

			<section>
				<h2 className="font-semibold">AI training and data mining</h2>
				<p className="text-sm text-stone-600">
					Recorded as a CAWG training and data mining assertion in every text
					you sign with this profile.
				</p>
				<div className="mt-3 space-y-2">
					{profile.training.map((preference, index) => (
						<div
							className="grid items-center gap-2 sm:grid-cols-[12rem_12rem_1fr]"
							key={preference.category}
						>
							<span>{TRAINING_CATEGORY_LABELS[preference.category]}</span>
							<select
								aria-label={`${TRAINING_CATEGORY_LABELS[preference.category]} use`}
								className={input}
								onChange={(e) =>
									set(
										"training",
										profile.training.map((t, i) =>
											i === index
												? {
														...t,
														use: e.target
															.value as (typeof TRAINING_USE_VALUES)[number],
													}
												: t,
										),
									)
								}
								value={preference.use}
							>
								{TRAINING_USE_VALUES.map((use) => (
									<option key={use} value={use}>
										{TRAINING_USE_LABELS[use]}
									</option>
								))}
							</select>
							{preference.use === "constrained" && (
								<input
									aria-label="Conditions"
									className={input}
									onChange={(e) =>
										set(
											"training",
											profile.training.map((t, i) =>
												i === index
													? { ...t, constraintInfo: e.target.value }
													: t,
											),
										)
									}
									placeholder="Conditions, e.g. contact me for a licence"
									value={preference.constraintInfo}
								/>
							)}
						</div>
					))}
				</div>
			</section>

			{(error ?? serverError) && (
				<p className="text-sm text-red-700">{error ?? serverError?.message}</p>
			)}
			<div className="flex gap-3">
				<button
					className="bg-ink rounded-md px-4 py-2 font-medium text-white hover:bg-stone-700 disabled:opacity-50"
					disabled={pending}
					type="submit"
				>
					{id ? "Save profile" : "Create profile"}
				</button>
				{id && (
					<button
						className="rounded-md px-4 py-2 text-red-700 hover:bg-red-50 disabled:opacity-50"
						disabled={pending}
						onClick={() => {
							if (
								confirm(
									"Delete this profile? Signed texts keep their credentials.",
								)
							) {
								remove.mutate({ id });
							}
						}}
						type="button"
					>
						Delete
					</button>
				)}
			</div>
		</form>
	);
}
