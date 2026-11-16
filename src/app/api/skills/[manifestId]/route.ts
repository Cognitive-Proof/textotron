import { strToU8, zipSync } from "fflate";

import { parseSkillMd } from "~/lib/document";
import { db } from "~/server/db";

/**
 * A signed skill as a zip of its directory: `<name>/SKILL.md` and its other
 * files, byte for byte as signed. The directory digest covers the exact
 * bytes, so nothing here may rewrite line endings or encodings.
 */
export async function GET(
	_request: Request,
	{ params }: { params: Promise<{ manifestId: string }> },
) {
	const manifestId = decodeURIComponent((await params).manifestId);
	const document = await db.document.findFirst({
		where: { manifestId, kind: "skill", signedAt: { not: null } },
	});
	if (!document?.signedText) {
		return new Response("Not found", { status: 404 });
	}

	const rawName = parseSkillMd(document.signedText).fields.name ?? "skill";
	// The folder name must be a safe single path segment.
	const name = /^[a-z0-9][a-z0-9-]{0,63}$/.test(rawName) ? rawName : "skill";

	const entries: Record<string, Uint8Array> = {
		[`${name}/SKILL.md`]: strToU8(document.signedText),
	};
	for (const file of document.files) {
		entries[`${name}/${file.path}`] = strToU8(file.content);
	}
	const zip = zipSync(entries, { level: 6 });

	return new Response(zip, {
		headers: {
			"content-type": "application/zip",
			"content-disposition": `attachment; filename="${name}.zip"`,
			"cache-control": "public, max-age=31536000, immutable",
		},
	});
}
