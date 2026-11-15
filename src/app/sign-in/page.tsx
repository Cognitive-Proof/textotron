import { redirect } from "next/navigation";

import { SiteHeader } from "~/app/_components/site-header";
import { googleSignInEnabled } from "~/server/better-auth/config";
import { getSession } from "~/server/better-auth/server";
import { SignInForm } from "./sign-in-form";

export default async function SignInPage() {
	if (await getSession()) redirect("/dashboard");
	return (
		<>
			<SiteHeader />
			<main className="mx-auto max-w-sm px-4 py-16">
				<SignInForm googleEnabled={googleSignInEnabled} />
			</main>
		</>
	);
}
