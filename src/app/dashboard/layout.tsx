import { redirect } from "next/navigation";

import { getSession } from "~/server/better-auth/server";
import { DashboardNav } from "./_components/dashboard-nav";

export default async function DashboardLayout({
	children,
}: {
	children: React.ReactNode;
}) {
	const session = await getSession();
	if (!session) redirect("/sign-in");

	return (
		<div className="min-h-screen">
			<DashboardNav label={session.user.name || session.user.email} />
			<main className="mx-auto max-w-6xl px-4 py-8">{children}</main>
		</div>
	);
}
