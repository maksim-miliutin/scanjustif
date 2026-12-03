import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { checkInvoice, type InvoiceRuleId } from "../../src/domain/invoice/check.ts";
import { invoiceFrom, STAY, type InvoiceLineValues, type InvoiceValues } from "../support/invoice.ts";

function checks(document: InvoiceValues, ...lines: InvoiceLineValues[])
{
	return checkInvoice(invoiceFrom(document, ...lines)).map(({ ruleId, status, line, findings, missing, reason }) =>
		({ ruleId, status, line, findings, missing, ...(reason === undefined ? {} : { reason }) }));
}

function rule(ruleId: InvoiceRuleId, document: InvoiceValues, ...lines: InvoiceLineValues[])
{
	return checks(document, ...lines).filter((each) => each.ruleId === ruleId);
}

const asked = (ruleId: InvoiceRuleId, line: number | null, ...findings: object[]) =>
	[{ ruleId, status: "needs-review", line, findings, missing: [] }];
const consistent = (ruleId: InvoiceRuleId, line: number | null) =>
	[{ ruleId, status: "consistent", line, findings: [], missing: [] }];
const unknown = (ruleId: InvoiceRuleId, line: number | null, ...missing: string[]) =>
	[{ ruleId, status: "incomplete", line, findings: [], missing }];

describe("an invoice", () =>
{
	it("checks the total first, then only the lines it recognises", () =>
	{
		assert.deepEqual(
			checks(
				{ ...STAY, totalCents: "1 157,00" },
				{ label: "Frais de séjour", amountCents: "1 000,00" },
				{ label: "Forfait journalier", amountCents: "92,00" },
				{ label: "Honoraires", amountCents: "65,00" },
			).map((each) => [each.ruleId, each.line, each.status]),
			[["F5", null, "consistent"], ["F3", 2, "consistent"]],
		);
	});

	it("never reports consistent for an empty invoice", () =>
	{
		assert.deepEqual(checks({}), [
			{ ruleId: "F5", status: "incomplete", line: null, findings: [], missing: [], reason: "no-line" },
		]);
	});
});

describe("F1, fees that are not care", () =>
{
	it("asks about each fee the DGCCRF lists", () =>
	{
		assert.deepEqual(rule("F1", {}, { label: "Frais de dossier", amountCents: "15" }), asked("F1", 1, {
			kind: "extra-fee",
			fee: "file",
		}));
		assert.deepEqual(rule("F1", {}, { label: "Annulation" }), asked("F1", 1, { kind: "extra-fee", fee: "cancellation" }));
	});
});

describe("F2, services charged only on request", () =>
{
	it("asks whether the service was requested", () =>
	{
		assert.deepEqual(
			rule("F2", {}, { label: "Honoraires" }, { label: "Chambre particulière", amountCents: "85" }),
			asked("F2", 2, { kind: "on-request", service: "room" }),
		);
	});
});

describe("F3, the daily fee", () =>
{
	const fee = (amountCents: string) => ({ label: "Forfait journalier", amountCents });

	// The day of discharge is due too: 2 to 5 November is four days.
	it("accepts up to one fee a day, the day of discharge included", () =>
	{
		assert.deepEqual(rule("F3", STAY, fee("92,00")), consistent("F3", 1));
		assert.deepEqual(rule("F3", STAY, fee("69,00")), consistent("F3", 1));
		assert.deepEqual(rule("F3", { ...STAY, psychiatry: "yes" }, fee("68,00")), consistent("F3", 1));
	});

	it("asks about more days than the stay", () =>
	{
		assert.deepEqual(
			rule("F3", STAY, fee("115,00")),
			asked("F3", 1, { kind: "daily-above-stay", amountCents: 11500, days: 4, maxCents: 9200 }),
		);
		assert.deepEqual(
			rule("F3", { ...STAY, psychiatry: "yes" }, fee("92,00")),
			asked("F3", 1, { kind: "daily-above-stay", amountCents: 9200, days: 4, maxCents: 6800 }),
		);
	});

	it("asks about an amount that is no whole number of days", () =>
	{
		assert.deepEqual(
			rule("F3", STAY, fee("80,00")),
			asked("F3", 1, { kind: "daily-not-multiple", amountCents: 8000, rateCents: 2300 }),
		);
	});

	it("takes the fee of each day across a change of amount", () =>
	{
		const across = { admission: "2026-02-27", discharge: "2026-03-02", psychiatry: "no" };

		// Two days at 20 € and two at 23 €.
		assert.deepEqual(rule("F3", across, fee("86,00")), consistent("F3", 1));
		assert.deepEqual(rule("F3", across, fee("81,00")), consistent("F3", 1));
		assert.deepEqual(
			rule("F3", across, fee("92,00")),
			asked("F3", 1, { kind: "daily-above-stay", amountCents: 9200, days: 4, maxCents: 8600 }),
		);
	});

	it("says what it needs, and what it cannot compare", () =>
	{
		assert.deepEqual(rule("F3", {}, { label: "FJ" }), unknown("F3", 1, "amountCents", "admission", "discharge", "psychiatry"));
		assert.deepEqual(
			rule("F3", { admission: "2017-12-30", discharge: "2018-01-02", psychiatry: "no" }, fee("80")),
			[{ ...unknown("F3", 1)[0], reason: "before-table" }],
		);
	});
});

describe("F4, the flat participation on costly acts", () =>
{
	const part = (amountCents: string) => ({ label: "Participation forfaitaire", amountCents });

	it("accepts an amount up to the cap of the day", () =>
	{
		assert.deepEqual(rule("F4", STAY, part("32,00")), consistent("F4", 1));
		assert.deepEqual(rule("F4", STAY, part("27,50")), consistent("F4", 1));
	});

	it("asks about an amount above the cap", () =>
	{
		assert.deepEqual(
			rule("F4", STAY, part("40,00")),
			asked("F4", 1, { kind: "flat-above-cap", amountCents: 4000, capCents: 3200 }),
		);
		assert.deepEqual(
			rule("F4", { admission: "2026-03-20" }, part("32,00")),
			asked("F4", 1, { kind: "flat-above-cap", amountCents: 3200, capCents: 2400 }),
		);
	});

	it("takes the day of discharge when there is one", () =>
	{
		assert.deepEqual(rule("F4", { admission: "2026-03-30", discharge: "2026-04-02" }, part("32,00")), consistent("F4", 1));
	});

	it("says what it needs, and what it cannot compare", () =>
	{
		assert.deepEqual(rule("F4", {}, { label: "PF 24" }), unknown("F4", 1, "amountCents", "admission"));
		assert.deepEqual(rule("F4", { admission: "2018-06-01" }, part("24")), [{ ...unknown("F4", 1)[0], reason: "before-table" }]);
	});
});

describe("F5, the total", () =>
{
	it("asks about a total that is not the sum of the lines", () =>
	{
		assert.deepEqual(
			rule("F5", { totalCents: "100" }, { label: "Honoraires", amountCents: "60" }, { label: "Frais", amountCents: "30" }),
			asked("F5", null, { kind: "total-differs", expectedCents: 9000, foundCents: 10000 }),
		);
	});

	it("needs the total and every amount", () =>
	{
		assert.deepEqual(rule("F5", {}, { label: "Honoraires" }), unknown("F5", null, "totalCents", "amountCents"));
	});
});
