"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";

import { authClient } from "~/server/better-auth/client";

const LINKS = [
	{ href: "/dashboard", label: "Texts" },
	{ href: "/dashboard/profiles", label: "Profiles" },
	{ href: "/verify", label: "Verify" },
];

export function DashboardNav({ label }: { label: string }) {
	const pathname = usePathname();
	const router = useRouter();

	return (
		<header className="border-b border-stone-200 bg-white">
			<div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3">
				<div className="flex items-center gap-6">
					<Link className="text-lg font-bold tracking-tight" href="/">
						Text<span className="text-accent">o</span>tron
					</Link>
					<nav className="flex gap-4 text-sm">
						{LINKS.map((link) => {
							const active =
								link.href === "/dashboard"
									? pathname === "/dashboard" ||
										pathname.startsWith("/dashboard/texts")
									: pathname.startsWith(link.href);
							return (
								<Link
									className={
										active ? "text-accent font-semibold" : "hover:text-accent"
									}
									href={link.href}
									key={link.href}
								>
									{link.label}
								</Link>
							);
						})}
					</nav>
				</div>
				<div className="flex items-center gap-3 text-sm">
					<span className="hidden text-stone-600 sm:inline">{label}</span>
					<button
						className="rounded-md border border-stone-300 px-3 py-1 hover:border-stone-400"
						onClick={async () => {
							await authClient.signOut();
							router.push("/");
							router.refresh();
						}}
						type="button"
					>
						Sign out
					</button>
				</div>
			</div>
		</header>
	);
}
