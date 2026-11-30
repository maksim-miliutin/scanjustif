import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { linesFromText } from "../../src/domain/documents/lines.ts";
import { readAmounts } from "../../src/domain/receipts/amounts.ts";

function read(...rows: string[])
{
	return readAmounts({ page: 1, lines: linesFromText(rows.join("\n")) });
}

function onLines(...lineIds: string[])
{
	return { kind: "document", page: 1, lineIds };
}

describe("receipt total", () =>
{
	it("takes TOTAL TTC and keeps cash and change apart", () =>
	{
		const draft = read("TOTAL TTC 24,90 €", "ESPÈCES 30,00 €", "RENDU 5,10 €");

		assert.deepEqual(draft.totalCents, { status: "suggested", value: 2490, source: onLines("line-1") });
		assert.deepEqual(draft.tenderedCents, { status: "suggested", value: 3000, source: onLines("line-2") });
		assert.deepEqual(draft.changeCents, { status: "suggested", value: 510, source: onLines("line-3") });
	});

	it("leaves HT and TVA lines as context", () =>
	{
		const draft = read("TOTAL HT 20,75 €", "TVA 4,15 €", "TOTAL TTC 24,90 €");

		assert.deepEqual(draft.totalCents, { status: "suggested", value: 2490, source: onLines("line-3") });
	});

	it("takes A PAYER after a subtotal and a discount", () =>
	{
		const draft = read("SOUS-TOTAL 29,90 €", "REMISE -5,00 €", "À PAYER 24,90 €");

		assert.deepEqual(draft.totalCents, { status: "suggested", value: 2490, source: onLines("line-3") });
		assert.deepEqual(draft.subtotalCents, { status: "suggested", value: 2990, source: onLines("line-1") });
		assert.deepEqual(draft.discountCents, { status: "suggested", value: 500, source: onLines("line-2") });
	});

	it("takes À RÉGLER as the amount to pay", () =>
	{
		const draft = read("À RÉGLER 18,75 €", "ESPÈCES 20,00 €", "MONNAIE 1,25 €");

		assert.deepEqual(draft.totalCents, { status: "suggested", value: 1875, source: onLines("line-1") });
	});

	it("reads the other labels that say what is to be paid", () =>
	{
		for (const label of ["TOTAL À RÉGLER", "NET À RÉGLER", "MONTANT À RÉGLER"])
		{
			assert.equal(read(`${label} 18,75 €`).totalCents.status, "suggested", label);
		}
	});

	it("does not take what is left to pay for the total", () =>
	{
		assert.deepEqual(read("RESTE À RÉGLER 5,00 €").totalCents, { status: "missing" });
	});

	it("only proposes a card amount for review", () =>
	{
		const draft = read("CARTE BANCAIRE", "TOTAL CB 24,90 €");

		assert.deepEqual(draft.totalCents, {
			status: "needs-review",
			candidates: [{ value: 2490, source: onLines("line-2") }],
		});
	});

	it("shows both values when two totals disagree", () =>
	{
		const draft = read("TOTAL TTC 24,90 €", "TOTAL À PAYER 21,90 €");

		assert.deepEqual(draft.totalCents, {
			status: "needs-review",
			candidates: [
				{ value: 2490, source: onLines("line-1") },
				{ value: 2190, source: onLines("line-2") },
			],
		});
	});

	it("merges two labels that agree", () =>
	{
		const draft = read("TOTAL TTC 24,90 €", "NET À PAYER 24,90 €");

		assert.deepEqual(draft.totalCents, {
			status: "suggested",
			value: 2490,
			source: onLines("line-1", "line-2"),
		});
	});

	it("keeps a printed zero apart from an unknown total", () =>
	{
		assert.deepEqual(read("TOTAL TTC 0,00 €").totalCents, {
			status: "suggested",
			value: 0,
			source: onLines("line-1"),
		});
		assert.deepEqual(read("ÉPICERIE", "PAIN 3,20 €", "TOTAL TT").totalCents, { status: "missing" });
	});

	it("does not promote a subtotal when the total is cut off", () =>
	{
		assert.deepEqual(read("SOUS-TOTAL 29,90 €").totalCents, { status: "missing" });
	});

	it("asks about a bare TOTAL that nothing confirms", () =>
	{
		assert.equal(read("TOTAL 24,90 €").totalCents.status, "needs-review");
		assert.equal(read("TOTAL 24,90 €", "ESPÈCES 30,00 €", "RENDU 1,00 €").totalCents.status, "needs-review");
	});

	it("suggests a bare TOTAL confirmed by cash or by a discount", () =>
	{
		assert.equal(read("TOTAL 24,90 €", "ESPÈCES 30,00 €", "RENDU 5,10 €").totalCents.status, "suggested");
		assert.equal(read("SOUS-TOTAL 29,90", "REMISE 5,00", "TOTAL 24,90").totalCents.status, "suggested");
	});

	it("suggests a bare TOTAL confirmed by a card or a mixed payment", () =>
	{
		assert.equal(read("TOTAL 24,90 €", "CB 24,90 €").totalCents.status, "suggested");
		assert.equal(read("TOTAL 24,90", "ESPÈCES 10,00", "CB 14,90").totalCents.status, "suggested");
		assert.equal(read("TOTAL 24,90 €", "CB 20,00 €").totalCents.status, "needs-review");
		assert.equal(read("TOTAL 24,90", "ESPÈCES 30,00", "CB 14,90").totalCents.status, "needs-review");
	});

	it("does not treat a card pre-authorisation as money paid", () =>
	{
		assert.equal(read("TOTAL 150,00", "PRÉ-AUTORISATION CB 150,00").totalCents.status, "needs-review");
		assert.deepEqual(read("PREAUTORISATION 150,00").totalCents, { status: "missing" });
	});

	it("keeps doubtful digits for review", () =>
	{
		assert.deepEqual(read("TOTAL TTC 24,9O €").totalCents, {
			status: "needs-review",
			candidates: [{ value: 2490, source: onLines("line-1") }],
		});
	});

	it("treats a minus sign on a total as suspicious", () =>
	{
		assert.deepEqual(read("TOTAL TTC -24,90 €").totalCents, {
			status: "needs-review",
			candidates: [{ value: 2490, source: onLines("line-1") }],
		});
	});

	it("asks which amount is meant when a total line holds two", () =>
	{
		assert.equal(read("TOTAL TTC 24,90 € DONT 4,15").totalCents.status, "needs-review");
	});

	it("links a label to the amount printed alone on the next line", () =>
	{
		assert.deepEqual(read("TOTAL TTC", "24,90 €").totalCents, {
			status: "suggested",
			value: 2490,
			source: onLines("line-1", "line-2"),
		});
		assert.deepEqual(read("TOTAL TTC", "PAIN 3,20 €").totalCents, { status: "missing" });
	});

	it("does not add up two payment lines on its own", () =>
	{
		const draft = read("TOTAL TTC 18,00 €", "TITRE RESTAURANT 9,00", "TITRE RESTAURANT 9,00");

		assert.equal(draft.tenderedCents.status, "needs-review");
	});

	it("reads the card part of a mixed payment", () =>
	{
		const draft = read("TOTAL TTC 24,90", "ESPÈCES 10,00", "CB 14,90");

		assert.deepEqual(draft.cardCents, { status: "suggested", value: 1490, source: onLines("line-3") });
		assert.equal(draft.totalCents.status, "suggested");
	});

	it("reads totals named before and after a discount", () =>
	{
		const draft = read("TOTAL AVANT REMISE 29,90", "REMISE 5,00", "TOTAL APRÈS REMISE 24,90");

		assert.deepEqual(draft.subtotalCents, { status: "suggested", value: 2990, source: onLines("line-1") });
		assert.deepEqual(draft.discountCents, { status: "suggested", value: 500, source: onLines("line-2") });
		assert.deepEqual(draft.totalCents, { status: "suggested", value: 2490, source: onLines("line-3") });
	});

	it("reads returned cash as change", () =>
	{
		const draft = read("ESPÈCES 30,00", "ESPÈCES RENDUES 5,10");

		assert.deepEqual(draft.tenderedCents, { status: "suggested", value: 3000, source: onLines("line-1") });
		assert.deepEqual(draft.changeCents, { status: "suggested", value: 510, source: onLines("line-2") });
	});

	it("ignores loyalty points", () =>
	{
		assert.deepEqual(read("TOTAL POINTS FIDELITE 12,00").totalCents, { status: "missing" });
	});
});
