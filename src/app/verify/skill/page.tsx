import { SiteHeader } from "~/app/_components/site-header";
import { SkillVerifyPanel } from "./skill-verify-panel";

export const metadata = { title: "Verify a skill · Textotron" };

export default function VerifySkillPage() {
	return (
		<>
			<SiteHeader />
			<main className="mx-auto max-w-3xl px-4 py-10">
				<h1 className="text-3xl font-bold">Verify a skill</h1>
				<p className="mt-2 text-stone-600">
					Choose a signed Agent Skill, as a .zip or a folder. Textotron checks
					SKILL.md against the C2PA manifest it links to, and every other file
					against the directory digest SKILL.md carries. Nothing is stored.
				</p>
				<SkillVerifyPanel />
			</main>
		</>
	);
}
