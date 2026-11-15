import Link from "next/link";

import { SiteHeader } from "~/app/_components/site-header";

const STEPS = [
	{
		title: "Write",
		body: "Draft in Markdown and see it rendered as you type. Paste from another signed text and Textotron recognises it, so you can credit it as an ingredient.",
	},
	{
		title: "Sign",
		body: "Sign with C2PA Content Credentials and a CAWG identity from your profile, including your preferences on AI training and data mining.",
	},
	{
		title: "Share",
		body: "Your text gets a public page. Every paragraph carries an invisible watermark, so copied excerpts lead back to the manifest and the full original.",
	},
	{
		title: "Verify",
		body: "Paste any text to find the signed sources it quotes, check their credentials, and see whether each quote matches the original.",
	},
];

export default function Home() {
	return (
		<>
			<SiteHeader />
			<main className="mx-auto max-w-5xl px-4 py-16">
				<h1 className="max-w-3xl text-4xl font-bold tracking-tight sm:text-5xl">
					Provenance for text that survives copy and paste.
				</h1>
				<p className="mt-6 max-w-2xl text-lg text-stone-600">
					Textotron signs your writing with C2PA Content Credentials and an
					invisible watermark, so quotes can be traced back to who wrote them
					and checked against the original.
				</p>
				<div className="mt-8 flex flex-wrap gap-3">
					<Link
						className="bg-accent rounded-md px-5 py-2.5 font-medium text-white hover:bg-teal-800"
						href="/dashboard"
					>
						Start writing
					</Link>
					<Link
						className="rounded-md border border-stone-300 bg-white px-5 py-2.5 font-medium hover:border-stone-400"
						href="/verify"
					>
						Verify a quote
					</Link>
				</div>

				<ol className="mt-16 grid gap-6 sm:grid-cols-2">
					{STEPS.map((step, i) => (
						<li
							className="rounded-lg border border-stone-200 bg-white p-6"
							key={step.title}
						>
							<span className="text-accent font-mono text-sm">0{i + 1}</span>
							<h2 className="mt-1 text-xl font-semibold">{step.title}</h2>
							<p className="mt-2 text-stone-600">{step.body}</p>
						</li>
					))}
				</ol>
			</main>
		</>
	);
}
