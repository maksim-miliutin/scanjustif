import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { linesFromText } from "../../src/domain/documents/lines.ts";
import { checkReceipt } from "../../src/domain/receipts/check.ts";
import { parseReceipt } from "../../src/domain/receipts/parse.ts";
import {
	confirmReceipt,
	emptyDraft,
	fieldOrigin,
	initialInputs,
	proposalsFor,
} from "../../src/domain/receipts/review.ts";

function parsed(...rows: string[])
{
	return parseReceipt({ page: 1, lines: linesFromText(rows.join("\n")) });
}

const control = ["TOTAL TTC 24,90 €", "ESPÈCES 30,00 €", "RENDU 5,10 €"];

describe("initialInputs", () =>
{
	it("fills only what was suggested", () =>
	{
		const inputs = initialInputs(parsed("TOTAL TTC 24,90 €", "TOTAL À PAYER 21,90 €", "28/11/2026"));

		assert.equal(inputs.totalCents, "");
		assert.equal(inputs.purchaseDate, "2026-11-28");
		assert.equal(inputs.currency, "EUR");
		assert.equal(inputs.changeCents, "");
	});

	it("offers every disputed value with its source", () =>
	{
		const draft = parsed("TOTAL TTC 24,90 €", "TOTAL À PAYER 21,90 €");

		assert.deepEqual(proposalsFor(draft, "totalCents").map((proposal) => proposal.input), ["24,90", "21,90"]);
		assert.deepEqual(proposalsFor(draft, "changeCents"), []);
	});
});

describe("confirmReceipt", () =>
{
	it("confirms suggestions and keeps their source", () =>
	{
		const draft = parsed(...control);
		const { receipt, invalid } = confirmReceipt(draft, initialInputs(draft));

		assert.deepEqual(invalid, []);
		assert.deepEqual(receipt.totalCents, {
			status: "confirmed",
			value: 2490,
			source: { kind: "document", page: 1, lineIds: ["line-1"] },
		});
		assert.equal(fieldOrigin(draft.totalCents, receipt.totalCents), "document");
		assert.deepEqual(receipt.merchant, { status: "missing" });
	});

	it("labels a changed value as corrected", () =>
	{
		const draft = parsed(...control);
		const { receipt } = confirmReceipt(draft, { ...initialInputs(draft), totalCents: "25,00" });

		assert.deepEqual(receipt.totalCents, { status: "confirmed", value: 2500, source: { kind: "manual" } });
		assert.equal(fieldOrigin(draft.totalCents, receipt.totalCents), "corrected");
	});

	it("labels a value typed into an empty form as manual", () =>
	{
		const draft = emptyDraft();
		const { receipt } = confirmReceipt(draft, { ...initialInputs(draft), totalCents: "0", currency: "€" });

		assert.deepEqual(receipt.totalCents, { status: "confirmed", value: 0, source: { kind: "manual" } });
		assert.equal(fieldOrigin(draft.totalCents, receipt.totalCents), "manual");
		assert.equal(receipt.currency.status === "confirmed" && receipt.currency.value, "EUR");
	});

	it("keeps the line of a candidate the user picked", () =>
	{
		const draft = parsed("TOTAL TTC 24,90 €", "TOTAL À PAYER 21,90 €");
		const { receipt } = confirmReceipt(draft, { ...initialInputs(draft), totalCents: "21,90" });

		assert.deepEqual(receipt.totalCents, {
			status: "confirmed",
			value: 2190,
			source: { kind: "document", page: 1, lineIds: ["line-2"] },
		});
	});

	it("names unreadable fields and keeps the others", () =>
	{
		const draft = emptyDraft();
		const { receipt, invalid } = confirmReceipt(draft, {
			...initialInputs(draft),
			totalCents: "24,9O",
			purchaseDate: "2026-02-30",
			currency: "euros",
			merchant: "  Boulangerie  ",
		});

		assert.deepEqual(invalid, ["purchaseDate", "totalCents", "currency"]);
		assert.equal(receipt.merchant.status === "confirmed" && receipt.merchant.value, "Boulangerie");
	});
});

describe("default currency", () =>
{
	it("offers the euro when the document gave no currency", () =>
	{
		const draft = parsed("TOTAL TTC 24,90");
		const { receipt } = confirmReceipt(draft, initialInputs(draft));

		assert.equal(initialInputs(draft).currency, "EUR");
		assert.equal(initialInputs(emptyDraft()).currency, "EUR");
		assert.deepEqual(receipt.currency, { status: "confirmed", value: "EUR", source: { kind: "manual" } });
		assert.equal(fieldOrigin(draft.currency, receipt.currency, "EUR"), "default");
	});

	it("leaves a disputed currency for the user to decide", () =>
	{
		const draft = parsed("TOTAL 24,90 CHF", "SOIT 26,10 €");

		assert.equal(draft.currency.status, "needs-review");
		assert.equal(initialInputs(draft).currency, "");
	});

	it("says who chose any other value", () =>
	{
		const draft = parsed("TOTAL TTC 24,90 €");
		const read = confirmReceipt(draft, initialInputs(draft)).receipt;
		const changed = confirmReceipt(emptyDraft(), { ...initialInputs(emptyDraft()), currency: "CHF" }).receipt;

		assert.equal(fieldOrigin(draft.currency, read.currency, "EUR"), "document");
		assert.equal(fieldOrigin(emptyDraft().currency, changed.currency, "EUR"), "manual");
	});

	it("keeps the field empty once the user clears it", () =>
	{
		const draft = emptyDraft();
		const { receipt, invalid } = confirmReceipt(draft, { ...initialInputs(draft), currency: "" });

		assert.deepEqual(invalid, []);
		assert.deepEqual(receipt.currency, { status: "missing" });
	});
});

describe("checkReceipt", () =>
{
	function checks(rows: readonly string[], edits: Partial<ReturnType<typeof initialInputs>> = {})
	{
		const draft = parsed(...rows);

		return checkReceipt(confirmReceipt(draft, { ...initialInputs(draft), ...edits }).receipt);
	}

	it("confirms the control receipt from cash and change", () =>
	{
		assert.deepEqual(checks(control).map(({ sources, ...rest }) => rest), [
			{ ruleId: "cash-change", status: "consistent", expectedCents: 2490, foundCents: 2490 },
		]);
		assert.equal(checks(control)[0]?.sources.length, 3);
	});

	it("shows what was expected and what was found", () =>
	{
		const [result] = checks(control, { totalCents: "21,90" });

		assert.equal(result?.status, "needs-review");
		assert.equal(result?.status === "needs-review" && result.expectedCents, 2490);
		assert.equal(result?.status === "needs-review" && result.foundCents, 2190);
	});

	it("adds the card part of a mixed payment", () =>
	{
		assert.equal(checks(["TOTAL TTC 24,90", "ESPÈCES 10,00", "CB 14,90", "RENDU 0,00"])[0]?.status, "consistent");
	});

	it("does not count an undecided card payment as zero", () =>
	{
		const [result] = checks(["TOTAL TTC 24,90", "ESPÈCES 10,00", "CB 14,90", "CB 14,00", "RENDU 0,00"]);

		assert.equal(result?.status, "incomplete");
		assert.deepEqual(result?.status === "incomplete" && result.missing, ["cardCents"]);
	});

	it("reports an undecided payment instead of staying silent", () =>
	{
		const [result] = checks(["TOTAL TTC 18,00", "TITRE RESTAURANT 9,00", "TITRE RESTAURANT 9,00"]);

		assert.equal(result?.ruleId, "cash-change");
		assert.deepEqual(result?.status === "incomplete" && result.missing, ["tenderedCents", "changeCents"]);
	});

	it("checks a discount against the total", () =>
	{
		const [result] = checks(["SOUS-TOTAL 29,90 €", "REMISE 5,00 €", "À PAYER 24,90 €"]);

		assert.equal(result?.ruleId, "subtotal-discount");
		assert.equal(result?.status, "consistent");
	});

	it("lists the fields a comparison lacks", () =>
	{
		const [result] = checks(["TOTAL TTC 24,90 €", "RENDU 5,10 €"]);

		assert.equal(result?.status, "incomplete");
		assert.deepEqual(result?.status === "incomplete" && result.missing, ["tenderedCents"]);
	});

	it("reports an unknown total even without anything to compare", () =>
	{
		const results = checks(["PAIN 3,20 €"]);

		assert.deepEqual(results, [{ ruleId: "total", status: "incomplete", sources: [], missing: ["totalCents"] }]);
	});

	it("claims nothing when only the total is known", () =>
	{
		assert.deepEqual(checks(["TOTAL TTC 24,90 €"]), []);
	});

	it("ignores values the user has not confirmed", () =>
	{
		assert.deepEqual(checkReceipt(parsed(...control)).map((result) => result.ruleId), ["total"]);
	});
});
