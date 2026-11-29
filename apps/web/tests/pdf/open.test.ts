import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";

import { parseReceipt } from "../../src/domain/receipts/parse.ts";
import { openPdf, type PdfDocument } from "../../src/integrations/pdf/open.ts";
import { lockedPdf } from "../support/locked-pdf.ts";
import { makePdf } from "../support/pdf.ts";

const receipt = [
	{ text: "ÉPICERIE DES TILLEULS", x: 40, y: 360 },
	{ text: "TOTAL TTC", x: 40, y: 200 },
	{ text: "24,90 €", x: 220, y: 200 },
];

const assets = fileURLToPath(new URL("../../node_modules/pdfjs-dist/", import.meta.url));

async function opened(data: Uint8Array): Promise<PdfDocument>
{
	const opening = await openPdf(data, assets);
	assert.ok(opening.ok, "the file should open");

	return opening.document;
}

describe("openPdf", () =>
{
	it("reads the text layer as page lines", async () =>
	{
		const document = await opened(makePdf([receipt]));
		const page = await document.readPage(1);
		await document.close();

		assert.deepEqual(page.lines.map((line) => line.text), ["ÉPICERIE DES TILLEULS", "TOTAL TTC 24,90 €"]);
		assert.deepEqual(
			[page.schemaVersion, page.page, page.width, page.height, page.source],
			[1, 1, 300, 400, "pdf-text"],
		);
		assert.match(page.engineVersion ?? "", /^pdf\.js \d/);
		assert.equal(page.lines[1]?.confidence, null);
	});

	it("feeds the same receipt rules as typed text", async () =>
	{
		const document = await opened(makePdf([receipt]));
		const draft = parseReceipt(await document.readPage(1));
		await document.close();

		assert.equal(draft.totalCents.status === "suggested" && draft.totalCents.value, 2490);
		assert.equal(draft.merchant.status === "suggested" && draft.merchant.value, "ÉPICERIE DES TILLEULS");
	});

	it("keeps pages apart", async () =>
	{
		const document = await opened(makePdf([receipt, [{ text: "CONDITIONS DE VENTE", x: 40, y: 360 }]]));
		const second = await document.readPage(2);
		await document.close();

		assert.equal(document.pageCount, 2);
		assert.deepEqual([second.page, ...second.lines.map((line) => line.text)], [2, "CONDITIONS DE VENTE"]);
	});

	it("places lines on a rotated page as it is shown", async () =>
	{
		const document = await opened(makePdf([receipt], { rotate: 90 }));
		const page = await document.readPage(1);
		await document.close();

		assert.deepEqual([page.width, page.height], [400, 300]);
		assert.deepEqual(page.lines.map((line) => line.text), ["ÉPICERIE DES TILLEULS", "TOTAL TTC 24,90 €"]);
		const total = page.lines[1]?.polygon;
		// The writing runs down the shown page: the second corner is below the first.
		assert.ok(total !== undefined && total !== null && total[1].y - total[0].y > 0.5);
	});

	it("refuses more than ten pages", async () =>
	{
		assert.deepEqual(await openPdf(makePdf(Array.from({ length: 11 }, () => receipt))), {
			ok: false,
			problem: "too-many-pages",
		});
	});

	it("names a protected and a broken file", async () =>
	{
		assert.deepEqual(await openPdf(lockedPdf.slice()), { ok: false, problem: "password" });
		assert.deepEqual(await openPdf(new TextEncoder().encode("%PDF-1.7 broken")), { ok: false, problem: "unreadable" });
	});
});
