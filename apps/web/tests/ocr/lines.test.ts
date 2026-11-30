import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { parseReceipt } from "../../src/domain/receipts/parse.ts";
import { linesFromOcr, type OcrBlock } from "../../src/integrations/ocr/lines.ts";

const line = (text: string, confidence = 91, bbox = { x0: 50, y0: 100, x1: 250, y1: 120 }) => ({
	text,
	confidence,
	bbox,
});

const blocks = (...paragraphs: ReturnType<typeof line>[][]): OcrBlock[] =>
	paragraphs.map((lines) => ({ paragraphs: [{ lines }] }));

describe("linesFromOcr", () =>
{
	it("keeps the reading order across blocks, with stable ids and clean text", () =>
	{
		const lines = linesFromOcr(blocks([line("ÉPICERIE  DES TILLEULS\n")], [line("TOTAL TTC 24,90\n")]), 500, 1000);

		assert.deepEqual(
			lines.map(({ id, text }) => [id, text]),
			[
				["line-1", "ÉPICERIE DES TILLEULS"],
				["line-2", "TOTAL TTC 24,90"],
			],
		);
	});

	it("turns the box into four corners between 0 and 1", () =>
	{
		const [only] = linesFromOcr(blocks([line("PAIN")]), 500, 1000);

		assert.deepEqual(only?.polygon, [
			{ x: 0.1, y: 0.1 },
			{ x: 0.5, y: 0.1 },
			{ x: 0.5, y: 0.12 },
			{ x: 0.1, y: 0.12 },
		]);
	});

	it("keeps corners inside the picture", () =>
	{
		const [only] = linesFromOcr(blocks([line("PAIN", 91, { x0: -5, y0: 990, x1: 600, y1: 1010 })]), 500, 1000);

		assert.deepEqual(only?.polygon?.[0], { x: 0, y: 0.99 });
		assert.deepEqual(only?.polygon?.[2], { x: 1, y: 1 });
	});

	it("gives no box when the engine's box is empty", () =>
	{
		const [only] = linesFromOcr(blocks([line("PAIN", 91, { x0: 40, y0: 40, x1: 40, y1: 60 })]), 500, 1000);

		assert.deepEqual([only?.text, only?.polygon], ["PAIN", null]);
	});

	it("brings confidence to 0 to 1, or none", () =>
	{
		const lines = linesFromOcr(blocks([line("A", 87), line("B", 130), line("C", -1), line("D", Number.NaN)]), 500, 1000);

		assert.deepEqual(
			lines.map((each) => each.confidence),
			[0.87, 1, 0, null],
		);
	});

	it("skips blank lines and accepts an empty answer", () =>
	{
		assert.deepEqual(linesFromOcr(blocks([line(" \n"), line("PAIN")]), 500, 1000).map((each) => each.id), ["line-1"]);
		assert.deepEqual(linesFromOcr(null, 500, 1000), []);
	});

	it("feeds the receipt rules", () =>
	{
		const lines = linesFromOcr(blocks([line("TOTAL TTC 24,90"), line("ESPÈCES 30,00"), line("RENDU 5,10")]), 500, 1000);
		const draft = parseReceipt({ page: 1, lines });

		assert.equal(draft.totalCents.status === "suggested" && draft.totalCents.value, 2490);
	});
});
