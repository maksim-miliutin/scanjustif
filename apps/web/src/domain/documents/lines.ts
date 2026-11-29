import type { RecognizedLine } from "./types.ts";

/** Typed or pasted text in the same shape an OCR engine returns. Blank rows are skipped. */
export function linesFromText(text: string): RecognizedLine[]
{
	return text
		.split(/\r?\n/)
		.map((row) => row.trim())
		.filter((row) => row !== "")
		.map((row, index) => ({ id: `line-${index + 1}`, text: row, polygon: null, confidence: null }));
}
