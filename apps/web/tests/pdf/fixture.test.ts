import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";

import { parseReceipt } from "../../src/domain/receipts/parse.ts";
import { initialInputs } from "../../src/domain/receipts/review.ts";
import { openPdf } from "../../src/integrations/pdf/open.ts";

const path = (relative: string) => fileURLToPath(new URL(relative, import.meta.url));

describe("the sample PDF receipt", () =>
{
	it("reads as fixtures/README.md says", async () =>
	{
		const data = new Uint8Array(readFileSync(path("../../../../fixtures/ticket-fictif.pdf")));
		const opening = await openPdf(data, path("../../node_modules/pdfjs-dist/"));
		assert.ok(opening.ok);
		const page = await opening.document.readPage(1);
		await opening.document.close();

		assert.deepEqual(initialInputs(parseReceipt(page)), {
			merchant: "ÉPICERIE DES TILLEULS",
			purchaseDate: "2026-11-28",
			totalCents: "24,90",
			currency: "EUR",
			subtotalCents: "",
			discountCents: "",
			tenderedCents: "30,00",
			cardCents: "",
			changeCents: "5,10",
		});
	});
});
