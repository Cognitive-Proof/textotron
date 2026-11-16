import { redirect } from "next/navigation";

import { SiteHeader } from "~/app/_components/site-header";
import {
	passwordSignInEnabled,
	socialProviders,
} from "~/server/better-auth/config";
import { getSession } from "~/server/better-auth/server";
import { SignInForm } from "./sign-in-form";

export default async function SignInPage({
	searchParams,
}: {
	searchParams: Promise<{ error?: string }>;
}) {
	if (await getSession()) redirect("/dashboard");
	const { error } = await searchParams;
	return (
		<>
			<SiteHeader />
			<main className="mx-auto max-w-sm px-4 py-16">
				<SignInForm
					errorCode={error ?? null}
					passwordEnabled={passwordSignInEnabled}
					providers={socialProviders}
				/>
			</main>
		</>
	);
}
