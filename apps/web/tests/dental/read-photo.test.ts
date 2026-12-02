import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";

import { readQuote } from "../../src/domain/dental/read.ts";
import { linesFromWords, type OcrBlock } from "../../src/integrations/ocr/lines.ts";

/**
 * Answers of Tesseract 5.3 with the "fast" French data 4.1.0, in single block mode,
 * recorded on fixtures/devis-fictif.png drawn 3000 pixels wide as the site does, then on
 * the same picture turned by 2 degrees. The site runs Tesseract.js with the "best_int"
 * French data, which may read some words differently.
 */
const RECORDED = {
	straight: { file: "devis-droit.json", width: 3000, height: 2121 },
	turned: { file: "devis-tourne.json", width: 3000, height: 2171 },
};

function read(which: keyof typeof RECORDED)
{
	const { file, width, height } = RECORDED[which];
	const blocks = JSON.parse(readFileSync(new URL(`../support/ocr/${file}`, import.meta.url), "utf8")) as OcrBlock[];
	const reading = readQuote([{ page: 2, lines: linesFromWords(blocks, width, height) }]);
	assert.ok(reading.found, `${which}: no table`);

	return reading;
}

describe("reading a photo of a quote", () =>
{
	for (const which of ["straight", "turned"] as const)
	{
		it(`finds the acts and the totals of the ${which} picture`, () =>
		{
			const { entry, lineCount } = read(which);
			const column = (name: "code" | "nature" | "panier" | "limitCents" | "feeCents" | "base" | "restCents") =>
				entry.lines.map((line) => line[name].text);

			assert.equal(lineCount, 3);
			assert.deepEqual(column("code"), ["HBLD491", "HBLD745", "HN"]);
			assert.deepEqual(column("nature"), ["Couronne céramo-métallique", "Inlay core", "Acte hors nomenclature"]);
			assert.deepEqual(column("panier"), ["2", "2", "3"]);
			assert.deepEqual(column("limitCents"), ["566,50", "150,00", "Aucun"]);
			assert.deepEqual(column("feeCents"), ["620,00", "150,00", "80,00"]);
			assert.deepEqual(column("base"), ["120,00", "90,00", "NR"]);
			assert.deepEqual(column("restCents"), ["548,00", "96,00", "80,00"]);
			assert.deepEqual(
				[entry.document.totalFeeCents.text, entry.document.totalAmoCents.text, entry.document.totalRestCents.text],
				["850,00", "126,00", "724,00"],
			);
		});
	}
});
