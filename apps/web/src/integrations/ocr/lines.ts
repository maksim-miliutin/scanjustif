import type { Point, RecognizedLine } from "../../domain/documents/types.ts";

/** The part of a Tesseract.js "blocks" answer that places the lines. */
export type OcrBlock = {
	paragraphs: readonly {
		lines: readonly {
			text: string;
			/** 0 to 100. */
			confidence: number;
			/** In pixels of the picture that was read. */
			bbox: { x0: number; y0: number; x1: number; y1: number };
		}[];
	}[];
};

const within = (value: number) => Math.min(1, Math.max(0, value));

/** Brings an engine's answer to the shared page format. */
export function linesFromOcr(blocks: readonly OcrBlock[] | null, width: number, height: number): RecognizedLine[]
{
	return (blocks ?? [])
		.flatMap((block) => block.paragraphs)
		.flatMap((paragraph) => paragraph.lines)
		.map((line) => ({ ...line, text: line.text.replace(/\s+/g, " ").trim() }))
		.filter((line) => line.text !== "")
		.map(({ text, confidence, bbox: { x0, y0, x1, y1 } }, index) =>
		{
			const corner = (x: number, y: number): Point => ({ x: within(x / width), y: within(y / height) });

			return {
				id: `line-${index + 1}`,
				text,
				polygon:
					x1 > x0 && y1 > y0 ? [corner(x0, y0), corner(x1, y0), corner(x1, y1), corner(x0, y1)] : null,
				confidence: Number.isFinite(confidence) ? within(confidence / 100) : null,
			};
		});
}
