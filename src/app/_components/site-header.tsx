import Link from "next/link";

import { getSession } from "~/server/better-auth/server";

export async function SiteHeader() {
	const session = await getSession();
	return (
		<header className="border-b border-stone-200 bg-white">
			<div className="mx-auto flex max-w-5xl items-center justify-between px-4 py-3">
				<Link className="text-lg font-bold tracking-tight" href="/">
					Text<span className="text-accent">o</span>tron
				</Link>
				<nav className="flex items-center gap-3 text-sm whitespace-nowrap sm:gap-4">
					<Link className="hover:text-accent" href="/verify">
						Verify text
					</Link>
					<Link className="hover:text-accent" href="/verify/skill">
						Verify skill
					</Link>
					{session ? (
						<Link
							className="bg-ink rounded-md px-3 py-1.5 text-white hover:bg-stone-700"
							href="/dashboard"
						>
							Dashboard
						</Link>
					) : (
						<Link
							className="bg-ink rounded-md px-3 py-1.5 text-white hover:bg-stone-700"
							href="/sign-in"
						>
							Sign in
						</Link>
					)}
				</nav>
			</div>
		</header>
	);
}
