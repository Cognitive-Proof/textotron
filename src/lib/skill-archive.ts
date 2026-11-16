import { unzipSync } from "fflate";

/** A file from an uploaded skill, by its path inside the upload. */
export interface UploadedFile {
	path: string;
	bytes: Uint8Array;
}

/** A skill read from a zip or folder: SKILL.md and every other file. */
export interface SkillUpload {
	/** The folder holding SKILL.md, or "" when it is at the top. */
	folder: string;
	skillMd: string;
	files: UploadedFile[];
}

/** The entries of a zip, without folders. */
export function unzipEntries(zip: Uint8Array): UploadedFile[] {
	return Object.entries(unzipSync(zip))
		.filter(([path]) => !path.endsWith("/"))
		.map(([path, bytes]) => ({ path, bytes }));
}

/**
 * Finds the skill in an upload: the shallowest SKILL.md, and every other
 * file under its folder except `.git/`, as the directory digest counts them.
 * Throws a message for the user when there is no single skill.
 */
export function readSkill(entries: UploadedFile[]): SkillUpload {
	const all = entries
		.map((e) => ({ ...e, path: e.path.replace(/\\/g, "/") }))
		// macOS adds resource forks beside the zipped folder.
		.filter((e) => !e.path.startsWith("__MACOSX/"));

	const depth = (path: string) => path.split("/").length;
	const candidates = all
		.filter((e) => e.path === "SKILL.md" || e.path.endsWith("/SKILL.md"))
		.sort((a, b) => depth(a.path) - depth(b.path));
	const first = candidates[0];
	if (!first) throw new Error("No SKILL.md found.");
	if (candidates[1] && depth(candidates[1].path) === depth(first.path)) {
		throw new Error("Found more than one skill. Upload one at a time.");
	}

	const folder = first.path.slice(0, -"SKILL.md".length);
	let skillMd: string;
	try {
		// Keep a byte order mark: the C2PA hash covers the exact bytes.
		skillMd = new TextDecoder("utf-8", {
			fatal: true,
			ignoreBOM: true,
		}).decode(first.bytes);
	} catch {
		throw new Error("SKILL.md isn't valid UTF-8.");
	}

	const files = all
		.filter((e) => e !== first && e.path.startsWith(folder))
		.map((e) => ({ ...e, path: e.path.slice(folder.length) }))
		.filter((e) => e.path !== ".git" && !e.path.startsWith(".git/"));
	return { folder: folder.replace(/\/$/, ""), skillMd, files };
}

/** Base64 for a file's bytes, in chunks small enough for `fromCharCode`. */
export function toBase64(bytes: Uint8Array): string {
	let binary = "";
	for (let i = 0; i < bytes.length; i += 0x8000) {
		binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
	}
	return btoa(binary);
}
