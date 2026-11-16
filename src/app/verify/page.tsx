import Link from "next/link";

import { SiteHeader } from "~/app/_components/site-header";
import { VerifyPanel } from "./verify-panel";

export const metadata = { title: "Verify text · Textotron" };

export default function VerifyPage() {
	return (
		<>
			<SiteHeader />
			<main className="mx-auto max-w-3xl px-4 py-10">
				<h1 className="text-3xl font-bold">Verify text</h1>
				<p className="mt-2 text-stone-600">
					Paste text copied from a signed page. Textotron finds the watermarks
					in it, checks each source&apos;s Content Credentials, and shows
					whether each quote still matches the signed original. Text without a
					watermark is matched by its content (ISCC) instead, which finds whole
					texts, not short quotes.
				</p>
				<p className="mt-2 text-sm text-stone-600">
					Checking an Agent Skill?{" "}
					<Link className="text-accent underline" href="/verify/skill">
						Verify a skill
					</Link>
					.
				</p>
				<VerifyPanel />
			</main>
		</>
	);
}
