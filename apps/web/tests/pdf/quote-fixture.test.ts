import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";

import { readQuote } from "../../src/domain/dental/read.ts";
import { openPdf } from "../../src/integrations/pdf/open.ts";
import { makeQuotePdf } from "../support/quote-pdf.ts";
import { FORM_ROWS, FORM_TOTALS } from "../support/quote-pages.ts";

const path = (relative: string) => fileURLToPath(new URL(relative, import.meta.url));

const fixture = () => new Uint8Array(readFileSync(path("../../../../fixtures/devis-fictif.pdf")));

describe("the sample PDF quote", () =>
{
	it("is the invented quote of tests/support, unchanged", () =>
	{
		assert.deepEqual(fixture(), makeQuotePdf());
	});

	it("reads as fixtures/README.md says", async () =>
	{
		const opening = await openPdf(fixture(), path("../../node_modules/pdfjs-dist/"));
		assert.ok(opening.ok);
		const pages = [await opening.document.readPage(1), await opening.document.readPage(2)];
		await opening.document.close();
		const reading = readQuote(pages);
		assert.ok(reading.found);

		const filled = (record: Record<string, { text: string }>) =>
			Object.fromEntries(Object.entries(record).filter(([, value]) => value.text !== "").map(([name, value]) => [name, value.text]));
		assert.deepEqual(filled(reading.entry.document), { quoteDate: "2026-11-20", validUntil: "2027-02-20", ...FORM_TOTALS });
		assert.deepEqual(reading.entry.lines.map(filled), FORM_ROWS);
		assert.deepEqual(reading.pages, [2]);
	});
});
