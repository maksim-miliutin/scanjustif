import type { Point, RecognizedLine } from "../../domain/documents/types.ts";
import { linesFromPieces } from "../pdf/lines.ts";

/** In pixels of the picture that was read. */
type Box = { x0: number; y0: number; x1: number; y1: number };

export type OcrWord = { text: string; confidence: number; bbox: Box };

/** The part of a Tesseract.js "blocks" answer that places the lines and their words. */
export type OcrBlock = {
	paragraphs: readonly {
		lines: readonly {
			text: string;
			/** 0 to 100. */
			confidence: number;
			bbox: Box;
			words?: readonly OcrWord[];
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

const ocrLines = (blocks: readonly OcrBlock[] | null) =>
	(blocks ?? []).flatMap((block) => block.paragraphs).flatMap((paragraph) => paragraph.lines);

const middle = (values: readonly number[]) => [...values].sort((first, second) => first - second)[Math.floor(values.length / 2)];

/**
 * How far the printed lines lean, from the bottoms of their words. Radians, 0 when unknown.
 * Only lines of three words or more, a tenth of the picture wide or more, count: a few
 * words close together say little, as a letter like "y" reaches lower than the others.
 */
function leanOf(blocks: readonly OcrBlock[] | null, width: number): number
{
	const slopes = ocrLines(blocks).flatMap((line) =>
	{
		if (line.bbox.x1 - line.bbox.x0 < width / 10)
		{
			return [];
		}

		const words = line.words ?? [];
		const xs = words.map((word) => (word.bbox.x0 + word.bbox.x1) / 2);
		const ys = words.map((word) => word.bbox.y1);
		const meanX = xs.reduce((total, x) => total + x, 0) / Math.max(1, xs.length);
		const meanY = ys.reduce((total, y) => total + y, 0) / Math.max(1, ys.length);
		const spread = xs.reduce((total, x) => total + (x - meanX) ** 2, 0);
		const together = xs.reduce((total, x, index) => total + (x - meanX) * ((ys[index] ?? 0) - meanY), 0);

		return words.length < 3 || spread === 0 ? [] : [Math.atan(together / spread)];
	});

	return middle(slopes) ?? 0;
}

/**
 * Printed lines rebuilt from words. An engine often reads a table column by column, so
 * words are straightened by the lean of the picture, then joined again by height, with
 * their place across the page, as in a PDF. The words of one line read by the engine
 * share its bottom and its height: "core" and "Inlay" do not reach as low.
 */
export function linesFromWords(blocks: readonly OcrBlock[] | null, width: number, height: number): RecognizedLine[]
{
	const lean = leanOf(blocks, width);
	const cos = Math.cos(lean);
	const sin = Math.sin(lean);
	const pieces = ocrLines(blocks).flatMap((line) =>
	{
		const words = (line.words ?? []).filter(({ bbox: { x0, y0, x1, y1 } }) => x1 > x0 && y1 > y0);
		const turned = words.map(({ text, bbox: { x0, x1, y1 } }) =>
		{
			const centre = (x0 + x1) / 2;

			return { text, left: centre * cos + y1 * sin - (x1 - x0) / 2, bottom: -centre * sin + y1 * cos, width: x1 - x0 };
		});
		const bottom = middle(turned.map((each) => each.bottom)) ?? 0;
		const size = Math.max(...words.map(({ bbox }) => bbox.y1 - bbox.y0));

		return turned.map((each) => ({ str: each.text, transform: [size, 0, 0, size, each.left, height - bottom], width: each.width }));
	});

	return linesFromPieces(pieces, { transform: [1, 0, 0, -1, 0, height], width, height, scale: 1 });
}
