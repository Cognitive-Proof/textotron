"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

import { authClient } from "~/server/better-auth/client";
import type { SocialProvider } from "~/server/better-auth/config";

const PROVIDER_LABELS: Record<SocialProvider, string> = {
	github: "GitHub",
	google: "Google",
};

export function SignInForm({ providers }: { providers: SocialProvider[] }) {
	const router = useRouter();
	const [mode, setMode] = useState<"signIn" | "signUp">("signIn");
	const [name, setName] = useState("");
	const [email, setEmail] = useState("");
	const [password, setPassword] = useState("");
	const [error, setError] = useState<string | null>(null);
	const [pending, setPending] = useState(false);

	async function submit(event: React.FormEvent) {
		event.preventDefault();
		setPending(true);
		setError(null);
		const result =
			mode === "signIn"
				? await authClient.signIn.email({ email, password })
				: await authClient.signUp.email({ name, email, password });
		setPending(false);
		if (result.error) {
			setError(result.error.message ?? "Something went wrong.");
			return;
		}
		router.push("/dashboard");
		router.refresh();
	}

	async function social(provider: SocialProvider) {
		setError(null);
		const result = await authClient.signIn.social({
			provider,
			callbackURL: "/dashboard",
		});
		if (result.error) {
			setError(
				result.error.message ?? `${PROVIDER_LABELS[provider]} sign-in failed.`,
			);
		}
	}

	const input =
		"w-full rounded-md border border-stone-300 bg-white px-3 py-2 focus:border-accent focus:outline-none";

	return (
		<div>
			<h1 className="text-2xl font-bold">
				{mode === "signIn" ? "Sign in" : "Create an account"}
			</h1>

			{providers.length > 0 && (
				<>
					<div className="mt-6 space-y-2">
						{providers.map((provider) => (
							<button
								className="w-full rounded-md border border-stone-300 bg-white px-3 py-2 font-medium hover:border-stone-400"
								key={provider}
								onClick={() => social(provider)}
								type="button"
							>
								Continue with {PROVIDER_LABELS[provider]}
							</button>
						))}
					</div>
					<p className="my-4 text-center text-sm text-stone-500">or</p>
				</>
			)}

			<form
				className={providers.length > 0 ? "space-y-3" : "mt-6 space-y-3"}
				onSubmit={submit}
			>
				{mode === "signUp" && (
					<label className="block">
						<span className="text-sm">Name</span>
						<input
							autoComplete="name"
							className={input}
							onChange={(e) => setName(e.target.value)}
							required
							value={name}
						/>
					</label>
				)}
				<label className="block">
					<span className="text-sm">Email</span>
					<input
						autoComplete="email"
						className={input}
						onChange={(e) => setEmail(e.target.value)}
						required
						type="email"
						value={email}
					/>
				</label>
				<label className="block">
					<span className="text-sm">Password</span>
					<input
						autoComplete={
							mode === "signIn" ? "current-password" : "new-password"
						}
						className={input}
						minLength={8}
						onChange={(e) => setPassword(e.target.value)}
						required
						type="password"
						value={password}
					/>
				</label>
				{error && <p className="text-sm text-red-700">{error}</p>}
				<button
					className="bg-ink w-full rounded-md px-3 py-2 font-medium text-white hover:bg-stone-700 disabled:opacity-50"
					disabled={pending}
					type="submit"
				>
					{mode === "signIn" ? "Sign in" : "Create account"}
				</button>
			</form>

			<p className="mt-6 text-center text-sm text-stone-600">
				{mode === "signIn" ? "New here? " : "Already have an account? "}
				<button
					className="text-accent underline"
					onClick={() => {
						setMode(mode === "signIn" ? "signUp" : "signIn");
						setError(null);
					}}
					type="button"
				>
					{mode === "signIn" ? "Create an account" : "Sign in"}
				</button>
			</p>
		</div>
	);
}
