import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { linesFromText } from "../../src/domain/documents/lines.ts";
import { checkReceipt } from "../../src/domain/receipts/check.ts";
import { parseReceipt } from "../../src/domain/receipts/parse.ts";
import { confirmReceipt, initialInputs } from "../../src/domain/receipts/review.ts";
import { exampleReceipt } from "../../src/examples/receipt.ts";
import { describeCheck, displayValue } from "../../src/features/receipt/text.ts";

describe("fictitious example", () =>
{
	it("reads fully and agrees with itself", () =>
	{
		const draft = parseReceipt({ page: 1, lines: linesFromText(exampleReceipt) });
		const inputs = initialInputs(draft);
		const results = checkReceipt(confirmReceipt(draft, inputs).receipt);

		assert.equal(inputs.merchant, "ÉPICERIE DES TILLEULS");
		assert.equal(inputs.purchaseDate, "2026-11-28");
		assert.equal(inputs.totalCents, "24,90");
		assert.deepEqual(results.map((result) => [result.ruleId, result.status]), [["cash-change", "consistent"]]);
	});
});

describe("result wording", () =>
{
	it("states the expected value, the found value and the gap", () =>
	{
		const message = describeCheck(
			{ ruleId: "cash-change", status: "needs-review", sources: [], expectedCents: 2490, foundCents: 2190 },
			"EUR",
		);

		assert.equal(
			message,
			"Paiement et monnaie rendue : à vérifier. Attendu 24,90 €, trouvé 21,90 €, écart 3,00 €.",
		);
	});

	it("names the missing fields in French", () =>
	{
		const message = describeCheck({ ruleId: "total", status: "incomplete", sources: [], missing: ["totalCents"] }, null);

		assert.equal(message, "Total : informations manquantes (Total TTC).");
	});

	it("shows dates in the French order and amounts without an unconfirmed currency", () =>
	{
		assert.equal(displayValue("purchaseDate", "2026-11-28", null), "28/11/2026");
		assert.equal(displayValue("totalCents", 2490, null), "24,90");
	});
});
