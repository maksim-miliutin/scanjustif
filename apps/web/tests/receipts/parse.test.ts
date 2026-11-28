import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { linesFromText } from "../../src/domain/documents/lines.ts";
import { parseReceipt } from "../../src/domain/receipts/parse.ts";

const text = ["ÉPICERIE DES TILLEULS", "28/11/2026 12:04", "TOTAL TTC 24,90 €", "ESPÈCES 30,00 €", "RENDU 5,10 €"];

describe("parseReceipt", () =>
{
	it("fills every field it can prove and leaves the rest missing", () =>
	{
		const draft = parseReceipt({ page: 1, lines: linesFromText(text.join("\n")) });
		const values = Object.fromEntries(
			Object.entries(draft).map(([name, field]) => [name, field.status === "suggested" ? field.value : field.status]),
		);

		assert.deepEqual(values, {
			merchant: "ÉPICERIE DES TILLEULS",
			purchaseDate: "2026-11-28",
			totalCents: 2490,
			currency: "EUR",
			subtotalCents: "missing",
			discountCents: "missing",
			tenderedCents: 3000,
			cardCents: "missing",
			changeCents: 510,
		});
	});

	it("gives the same fields for the same lines whatever read them", () =>
	{
		const typed = linesFromText(text.join("\n"));
		const scanned = typed.map((line) => ({ ...line, confidence: 0.4 }));

		assert.deepEqual(parseReceipt({ page: 1, lines: scanned }), parseReceipt({ page: 1, lines: typed }));
	});
});
