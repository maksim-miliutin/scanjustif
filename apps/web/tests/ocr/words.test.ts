import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { linesFromWords, type OcrBlock, type OcrWord } from "../../src/integrations/ocr/lines.ts";

const WIDTH = 1000;
const HEIGHT = 600;

/** A word printed at x, y on a straight page, then turned by the given angle in degrees. */
function word(text: string, x: number, y: number, turn = 0): OcrWord
{
	const radians = (turn * Math.PI) / 180;
	const width = text.length * 10;
	const centre = x + width / 2;
	const turnedCentre = centre * Math.cos(radians) - y * Math.sin(radians);
	const turnedBottom = centre * Math.sin(radians) + y * Math.cos(radians);

	return {
		text,
		confidence: 90,
		bbox: { x0: turnedCentre - width / 2, y0: turnedBottom - 20, x1: turnedCentre + width / 2, y1: turnedBottom },
	};
}

/** The engine groups words the way it likes. Here, one block per column, as it does with tables. */
function columns(...blocks: readonly OcrWord[][]): OcrBlock[]
{
	return blocks.map((words) => ({
		paragraphs: [{ lines: words.map((each) => ({ text: each.text, confidence: 90, bbox: each.bbox, words: [each] })) }],
	}));
}

describe("linesFromWords", () =>
{
	it("joins again the rows of a table that the engine read column by column", () =>
	{
		const blocks = columns(
			[word("HBLD491", 100, 200), word("HBLD745", 100, 260)],
			[word("Couronne", 300, 200), word("Inlay", 300, 260)],
			[word("620,00", 800, 201), word("150,00", 800, 259)],
		);
		const lines = linesFromWords(blocks, WIDTH, HEIGHT);

		assert.deepEqual(lines.map((line) => line.text), ["HBLD491 Couronne 620,00", "HBLD745 Inlay 150,00"]);
		assert.deepEqual(lines[0]?.parts?.map((part) => [part.text, part.left]), [["HBLD491", 0.1], ["Couronne", 0.3], ["620,00", 0.8]]);
	});

	it("straightens a picture taken slightly turned, so that a column keeps its place", () =>
	{
		const rows = [150, 250, 350, 450];
		const title = ["Traitement", "proposé", "Description", "précise"].map((text, index) => word(text, 100 + index * 150, 80, 2));
		const blocks: OcrBlock[] = [
			{ paragraphs: [{ lines: [{ text: "Traitement proposé", confidence: 90, bbox: { x0: 100, y0: 60, x1: 690, y1: 110 }, words: title }] }] },
			...columns(rows.map((y) => word("HBLD491", 100, y, 2)), rows.map((y) => word("620,00", 800, y, 2))),
		];
		const lines = linesFromWords(blocks, WIDTH, HEIGHT);

		assert.equal(lines.length, 5);
		lines.shift();
		const amounts = lines.map((line) => line.parts?.[1]?.left ?? Number.NaN);
		assert.ok(Math.max(...amounts) - Math.min(...amounts) < 0.002, String(amounts));
	});

	it("keeps the words of one printed line together, whatever their letters reach", () =>
	{
		const hanging = word("Inlay", 300, 208);
		const short = { ...word("core", 360, 200), bbox: { x0: 360, y0: 189, x1: 400, y1: 200 } };
		const blocks: OcrBlock[] = [
			...columns([word("HBLD745", 100, 200)]),
			{ paragraphs: [{ lines: [{ text: "Inlay core", confidence: 90, bbox: { x0: 300, y0: 188, x1: 400, y1: 208 }, words: [hanging, short] }] }] },
			...columns([word("150,00", 800, 200)]),
		];

		assert.deepEqual(linesFromWords(blocks, WIDTH, HEIGHT).map((line) => line.text), ["HBLD745 Inlay core 150,00"]);
	});

	it("gives nothing for an answer without words", () =>
	{
		assert.deepEqual(linesFromWords(null, WIDTH, HEIGHT), []);
		assert.deepEqual(linesFromWords([{ paragraphs: [{ lines: [{ text: "x", confidence: 1, bbox: { x0: 0, y0: 0, x1: 1, y1: 1 } }] }] }], WIDTH, HEIGHT), []);
	});
});
