import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { confirmInvoice, emptyInvoiceEntry, emptyInvoiceLine, type InvoiceEntry } from "../../src/domain/invoice/review.ts";

const typed = (text: string) => ({ text, absent: false });

function entryOf(document: Record<string, string>, ...lines: [string, string][]): InvoiceEntry
{
	const form = emptyInvoiceEntry();
	for (const [name, text] of Object.entries(document))
	{
		form.document[name as keyof typeof form.document] = typed(text);
	}

	return {
		...form,
		lines: lines.map(([label, amount]) => ({ ...emptyInvoiceLine(), label: typed(label), amountCents: typed(amount) })),
	};
}

describe("reading the invoice form", () =>
{
	it("starts with one empty line and nothing read", () =>
	{
		const { invoice, invalid } = confirmInvoice(emptyInvoiceEntry());

		assert.deepEqual(invoice, { admission: null, discharge: null, psychiatry: null, totalCents: null, lines: [] });
		assert.deepEqual(invalid, []);
	});

	it("reads dates, the ward, amounts and labels", () =>
	{
		const { invoice, invalid } = confirmInvoice(entryOf(
			{ admission: "2026-11-02", discharge: "2026-11-05", psychiatry: "yes", totalCents: "1 107,00" },
			["  Forfait journalier ", "92,00"],
			["Frais de séjour", "1015"],
		));

		assert.deepEqual(invalid, []);
		assert.deepEqual(invoice, {
			admission: "2026-11-02",
			discharge: "2026-11-05",
			psychiatry: true,
			totalCents: 110700,
			lines: [
				{ number: 1, label: "Forfait journalier", amountCents: 9200 },
				{ number: 2, label: "Frais de séjour", amountCents: 101500 },
			],
		});
	});

	it("keeps the place of a line on the form and leaves empty lines out", () =>
	{
		const { invoice } = confirmInvoice(entryOf({ psychiatry: "no" }, ["", ""], ["Télévision", ""], ["", "15"]));

		assert.equal(invoice.psychiatry, false);
		assert.deepEqual(invoice.lines, [
			{ number: 2, label: "Télévision", amountCents: null },
			{ number: 3, label: null, amountCents: 1500 },
		]);
	});

	it("names every value it cannot read, and never reads one as zero", () =>
	{
		const { invoice, invalid } = confirmInvoice(entryOf(
			{ admission: "2026-11-31", discharge: "demain", totalCents: "beaucoup" },
			["Frais de dossier", "15 euros"],
		));

		assert.deepEqual(invalid, [
			{ line: null, name: "admission" },
			{ line: null, name: "discharge" },
			{ line: null, name: "totalCents" },
			{ line: 1, name: "amountCents" },
		]);
		assert.deepEqual([invoice.admission, invoice.discharge, invoice.totalCents, invoice.lines[0]?.amountCents], [
			null,
			null,
			null,
			null,
		]);
	});

	it("refuses a discharge before the admission", () =>
	{
		const { invoice, invalid } = confirmInvoice(entryOf({ admission: "2026-11-05", discharge: "2026-11-02" }));

		assert.deepEqual(invalid, [{ line: null, name: "discharge" }]);
		assert.equal(invoice.discharge, null);
	});
});
