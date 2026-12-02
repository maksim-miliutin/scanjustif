import assert from "node:assert/strict";
import { describe, it } from "node:test";

import type { Point, RecognizedLine } from "../../src/domain/documents/types.ts";
import { hasUsableText, linesFromPieces, type TextPiece } from "../../src/integrations/pdf/lines.ts";

// A 200 by 300 point page shown upright: PDF counts y from the bottom, the screen from the top.
const upright = { transform: [1, 0, 0, -1, 0, 300], width: 200, height: 300, scale: 1 };

function piece(str: string, x: number, y: number, width: number): TextPiece
{
	return { str, transform: [10, 0, 0, 10, x, y], width };
}

function corners(line: RecognizedLine | undefined): number[][]
{
	return (line?.polygon ?? []).map((point: Point) => [Number(point.x.toFixed(3)), Number(point.y.toFixed(3))]);
}

describe("linesFromPieces", () =>
{
	it("joins a label and an amount printed far apart on one baseline", () =>
	{
		const lines = linesFromPieces([piece("24,90 €", 140, 100.5, 40), piece("TOTAL TTC", 20, 100, 60)], upright);

		assert.deepEqual(lines.map((line) => [line.id, line.text, line.confidence]), [["line-1", "TOTAL TTC 24,90 €", null]]);
	});

	it("orders lines from the top of the page", () =>
	{
		const lines = linesFromPieces([piece("TOTAL", 20, 100, 30), piece("PAIN", 20, 150, 30)], upright);

		assert.deepEqual(lines.map((line) => line.text), ["PAIN", "TOTAL"]);
	});

	it("does not split a number cut into touching pieces", () =>
	{
		const lines = linesFromPieces([piece("24,", 20, 100, 15), piece("90", 35, 100, 10)], upright);

		assert.equal(lines[0]?.text, "24,90");
	});

	it("drops blank pieces and collapses spaces", () =>
	{
		const lines = linesFromPieces([piece("  ", 10, 200, 5), piece("NET  A ", 20, 100, 40), piece(" PAYER", 61, 100, 30)], upright);

		assert.deepEqual(lines.map((line) => line.text), ["NET A PAYER"]);
	});

	it("places the box around the line, from 0 to 1 and from the top left", () =>
	{
		const [line] = linesFromPieces([piece("TOTAL TTC", 20, 100, 60), piece("24,90", 140, 100, 40)], upright);

		assert.deepEqual(corners(line), [[0.1, 0.633], [0.9, 0.633], [0.9, 0.673], [0.1, 0.673]]);
	});

	it("follows a page shown a quarter turn clockwise", () =>
	{
		const turned = { transform: [0, 1, 1, 0, 0, 0], width: 300, height: 200, scale: 1 };
		const lines = linesFromPieces(
			[piece("24,90", 140, 100, 40), piece("TOTAL", 20, 100, 60), piece("PAIN", 20, 150, 30)],
			turned,
		);

		assert.deepEqual(lines.map((line) => line.text), ["PAIN", "TOTAL 24,90"]);
		// Reading order of the corners follows the text, which now runs down the screen.
		assert.deepEqual(corners(lines[1]), [[0.367, 0.1], [0.367, 0.9], [0.327, 0.9], [0.327, 0.1]]);
	});

	it("keeps where each piece of a level line sits across the page", () =>
	{
		const [line] = linesFromPieces([piece("24,90 €", 140, 100.5, 40), piece(" TOTAL  TTC", 20, 100, 60)], upright);

		assert.deepEqual(line?.parts, [
			{ text: "TOTAL TTC", left: 0.1, right: 0.4 },
			{ text: "24,90 €", left: 0.7, right: 0.9 },
		]);
	});

	it("gives no pieces for a line that does not run across the page", () =>
	{
		const turned = { transform: [0, 1, 1, 0, 0, 0], width: 300, height: 200, scale: 1 };
		const [line] = linesFromPieces([piece("TOTAL", 20, 100, 60)], turned);

		assert.equal(line?.parts, undefined);
	});

	it("scales widths with the viewport", () =>
	{
		const doubled = { transform: [2, 0, 0, -2, 0, 600], width: 400, height: 600, scale: 2 };
		const [line] = linesFromPieces([piece("TOTAL TTC", 20, 100, 60)], doubled);

		assert.equal(corners(line)[1]?.[0], 0.4);
	});
});

describe("hasUsableText", () =>
{
	const lines = (...texts: string[]) => texts.map((text, index) => ({ id: `line-${index + 1}`, text, polygon: null, confidence: null }));

	it("rejects an empty layer and a stray page number", () =>
	{
		assert.equal(hasUsableText([]), false);
		assert.equal(hasUsableText(lines("1 / 1", "---------------")), false);
	});

	it("accepts a printed receipt", () =>
	{
		assert.equal(hasUsableText(lines("TOTAL TTC 24,90 €")), true);
	});
});
