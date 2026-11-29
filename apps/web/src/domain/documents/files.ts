export type FileKind = "pdf" | "jpeg" | "png" | "webp";

export type FileProblem = "empty" | "too-large" | "heic" | "unsupported";

export type FileCheck = { ok: true; kind: FileKind } | { ok: false; problem: FileProblem };

/** Starting values, to be revisited after trying real phones. */
export const LIMITS = {
	// Recent phones save photos of more than 10 MiB.
	imageBytes: 20 * 1024 * 1024,
	pdfBytes: 20 * 1024 * 1024,
	pdfPages: 10,
	/** Per picture kept in the page. A larger photo is shrunk to it. */
	pixels: 16_000_000,
	/** A larger photo is refused, because opening it could exhaust the memory. */
	sourcePixels: 64_000_000,
} as const;

/** How many leading bytes checkFile needs. A PDF header may start anywhere inside them. */
export const HEAD_BYTES = 1024;

const HEIC_BRANDS = ["heic", "heix", "heim", "heis", "hevc", "hevx", "mif1", "msf1"];

function kindOf(text: string): FileKind | null
{
	if (text.startsWith("\xff\xd8\xff"))
	{
		return "jpeg";
	}

	if (text.startsWith("\x89PNG\r\n\x1a\n"))
	{
		return "png";
	}

	if (text.startsWith("RIFF") && text.slice(8, 12) === "WEBP")
	{
		return "webp";
	}

	return text.includes("%PDF-") ? "pdf" : null;
}

/** The content decides. A file name and a declared type can both be wrong. */
export function checkFile(head: Uint8Array, size: number): FileCheck
{
	if (size === 0)
	{
		return { ok: false, problem: "empty" };
	}

	const text = String.fromCharCode(...head.subarray(0, HEAD_BYTES));
	const kind = kindOf(text);
	if (kind === null)
	{
		const heic = text.slice(4, 8) === "ftyp" && HEIC_BRANDS.includes(text.slice(8, 12));

		return { ok: false, problem: heic ? "heic" : "unsupported" };
	}

	if (size > (kind === "pdf" ? LIMITS.pdfBytes : LIMITS.imageBytes))
	{
		return { ok: false, problem: "too-large" };
	}

	return { ok: true, kind };
}
