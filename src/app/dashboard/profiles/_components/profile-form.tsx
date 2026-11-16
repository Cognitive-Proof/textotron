"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

import {
	CREATOR_ROLE_LABELS,
	CREATOR_ROLES,
	type DeclaredIdentity,
	type ProfileInput,
	profileInputSchema,
	TRAINING_CATEGORY_LABELS,
	TRAINING_USE_LABELS,
	TRAINING_USE_VALUES,
	VERIFIED_IDENTITY_FIELD_LABELS,
	VERIFIED_IDENTITY_LABELS,
	VERIFIED_IDENTITY_TYPES,
	type VerifiedIdentityType,
} from "~/lib/profile";
import { api } from "~/trpc/react";

const input =
	"w-full rounded-md border border-stone-300 bg-white px-3 py-2 focus:border-accent focus:outline-none";

export function ProfileForm({
	id,
	initial,
}: {
	id?: string;
	initial: ProfileInput;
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

	function setIdentity(index: number, change: Partial<DeclaredIdentity>) {
		set(
			"verifiedIdentities",
			profile.verifiedIdentities.map((v, i) =>
				i === index ? { ...v, ...change } : v,
			),
		);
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
				<h2 className="font-semibold">Identities</h2>
				<p className="text-sm text-stone-600">
					Where else you can be found, under your display name. These go into a
					CAWG identity assertion when you sign. Textotron doesn&apos;t check
					them, and the credential says they are self-attested. Without any,
					texts are signed without a CAWG identity.
				</p>
				<div className="mt-3 space-y-3">
					{profile.verifiedIdentities.map((identity, index) => {
						const labels = VERIFIED_IDENTITY_FIELD_LABELS[identity.type];
						return (
							<div
								className="grid gap-2 rounded-md border border-stone-200 bg-white p-3 sm:grid-cols-[10rem_1fr_1fr_auto]"
								key={identity.id}
							>
								<select
									aria-label="Identity type"
									className={input}
									onChange={(e) => {
										const type = e.target.value as VerifiedIdentityType;
										setIdentity(index, {
											type,
											// Only some types have a second field.
											provider: VERIFIED_IDENTITY_FIELD_LABELS[type].provider
												? identity.provider
												: "",
										});
									}}
									value={identity.type}
								>
									{VERIFIED_IDENTITY_TYPES.map((type) => (
										<option key={type} value={type}>
											{VERIFIED_IDENTITY_LABELS[type]}
										</option>
									))}
								</select>
								<input
									aria-label={labels.value}
									className={`${input} ${labels.provider ? "" : "sm:col-span-2"}`}
									onChange={(e) =>
										setIdentity(index, { value: e.target.value })
									}
									placeholder={`${labels.value} (${labels.valueHint})`}
									value={identity.value}
								/>
								{labels.provider && (
									<input
										aria-label={labels.provider}
										className={input}
										onChange={(e) =>
											setIdentity(index, { provider: e.target.value })
										}
										placeholder={labels.provider}
										type="url"
										value={identity.provider}
									/>
								)}
								<button
									className="rounded-md px-2 text-sm text-stone-500 hover:text-red-700"
									onClick={() =>
										set(
											"verifiedIdentities",
											profile.verifiedIdentities.filter((_, i) => i !== index),
										)
									}
									type="button"
								>
									Remove
								</button>
							</div>
						);
					})}
				</div>
				<button
					className="mt-3 rounded-md border border-stone-300 px-3 py-1.5 text-sm hover:border-stone-400"
					onClick={() =>
						set("verifiedIdentities", [
							...profile.verifiedIdentities,
							{
								id: crypto.randomUUID(),
								type: "cawg.social_media",
								provider: "",
								value: "",
							},
						])
					}
					type="button"
				>
					Add identity
				</button>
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
