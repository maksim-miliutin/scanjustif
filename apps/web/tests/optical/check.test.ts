import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { checkOpticalQuote, type OpticalRuleId } from "../../src/domain/optical/check.ts";
import type { OfferItem } from "../../src/domain/optical/types.ts";
import { DATES, opticalFrom, TODAY, type LensValues, type OpticalValues } from "../support/optical.ts";

type Extra = Parameters<typeof opticalFrom>[1];

function checks(document: OpticalValues, extra?: Extra, today = TODAY)
{
	return checkOpticalQuote(opticalFrom(document, extra), today).map(({ ruleId, status, item, findings, missing, reason }) =>
		({ ruleId, status, item, findings, missing, ...(reason === undefined ? {} : { reason }) }));
}

function rule(ruleId: OpticalRuleId, document: OpticalValues, extra?: Extra, today = TODAY)
{
	return checks(document, extra, today).filter((each) => each.ruleId === ruleId);
}

const asked = (ruleId: OpticalRuleId, item: OfferItem | null, ...findings: object[]) =>
	[{ ruleId, status: "needs-review", item, findings, missing: [] }];
const consistent = (ruleId: OpticalRuleId, item: OfferItem | null) =>
	[{ ruleId, status: "consistent", item, findings: [], missing: [] }];
const unknown = (ruleId: OpticalRuleId, item: OfferItem | null, ...missing: string[]) =>
	[{ ruleId, status: "incomplete", item, findings: [], missing }];

const lens = (design: string, sphere: string, cylinder: string, priceCents: string): LensValues =>
	({ design, sphere, cylinder, priceCents });

describe("an optical quote", () =>
{
	it("checks the quote, then each priced line of the offer, then its totals", () =>
	{
		assert.deepEqual(
			checks(
				{ ...DATES, frameCents: "30", adaptationCents: "10", subtotalCents: "62,50", amoCents: "10", amcCents: "52,50", remainingCents: "0" },
				{ right: lens("unifocal", "-1", "0", "32,50") },
			).map((each) => [each.ruleId, each.item, each.status]),
			[
				["O1", null, "consistent"],
				["O2", null, "consistent"],
				["O3", "frame", "consistent"],
				["O3", "right", "consistent"],
				["O3", "adaptation", "consistent"],
				["O4", null, "needs-review"],
				["O5", null, "consistent"],
			],
		);
	});

	it("never reports consistent for an empty quote", () =>
	{
		assert.deepEqual(checks({}).map((each) => each.status), ["incomplete", "incomplete", "incomplete", "incomplete"]);
	});
});

describe("O1, validity", () =>
{
	it("accepts two months or more", () =>
	{
		assert.deepEqual(rule("O1", DATES), consistent("O1", null));
	});

	it("asks when the quote is valid less than two months", () =>
	{
		assert.deepEqual(rule("O1", { issued: "2026-11-20", validUntil: "2026-12-31" }), asked("O1", null, {
			kind: "short-validity",
			minimum: "2027-01-20",
		}));
	});

	it("counts two months to the last day of a shorter month", () =>
	{
		assert.deepEqual(rule("O1", { issued: "2026-12-31", validUntil: "2027-02-28" }, {}, "2027-01-02"), consistent("O1", null));
	});

	it("asks when the date has passed, or is not on the quote", () =>
	{
		assert.deepEqual(rule("O1", DATES, {}, "2027-01-21"), asked("O1", null, { kind: "expired", validUntil: "2027-01-20" }));
		assert.deepEqual(rule("O1", { issued: "2026-11-20" }, { absent: ["validUntil"] }), asked("O1", null, { kind: "no-validity" }));
	});

	it("needs both dates", () =>
	{
		assert.deepEqual(rule("O1", { issued: "2026-11-20" }), unknown("O1", null, "validUntil"));
		assert.deepEqual(rule("O1", { validUntil: "2027-01-20" }), unknown("O1", null, "issued"));
	});
});

describe("O2, the 100 % santé offer", () =>
{
	it("asks when the person marked it empty, and then checks nothing else in it", () =>
	{
		assert.deepEqual(
			checks({ ...DATES, frameCents: "45" }, { absent: ["offer"] }).map((each) => each.ruleId),
			["O1", "O2"],
		);
		assert.deepEqual(rule("O2", DATES, { absent: ["offer"] }), asked("O2", null, { kind: "no-offer" }));
	});

	it("is not judged filled before a price is typed", () =>
	{
		assert.deepEqual(rule("O2", DATES), [{ ...unknown("O2", null)[0], reason: "no-line" }]);
		assert.deepEqual(rule("O2", { ...DATES, supplementsCents: "5" }), consistent("O2", null));
	});
});

describe("O3, price limits of class A", () =>
{
	it("limits the frame to 30 euros, adaptation to 10 and pairing to 15", () =>
	{
		assert.deepEqual(rule("O3", { ...DATES, frameCents: "30,01" }), asked("O3", "frame", {
			kind: "above-limit",
			priceCents: 3001,
			limitCents: 3000,
		}));
		assert.deepEqual(rule("O3", { ...DATES, adaptationCents: "12" }), asked("O3", "adaptation", {
			kind: "above-limit",
			priceCents: 1200,
			limitCents: 1000,
		}));
		assert.deepEqual(rule("O3", { ...DATES, pairingCents: "15" }), consistent("O3", "pairing"));
	});

	it("leaves the supplements out: their limits depend on what they are", () =>
	{
		assert.deepEqual(rule("O3", { ...DATES, supplementsCents: "60" }), []);
	});

	it("compares a lens with the limit of its correction", () =>
	{
		const right = lens("progressive", "-3", "-0,50", "105");
		assert.deepEqual(rule("O3", DATES, { right }), asked("O3", "right", { kind: "above-limit", priceCents: 10500, limitCents: 9500 }));
		assert.deepEqual(rule("O3", DATES, { left: lens("progressive", "-3", "-0,50", "95") }), consistent("O3", "left"));
	});

	it("without the correction, asks only above the highest limit of the design", () =>
	{
		assert.deepEqual(rule("O3", DATES, { right: { design: "progressive", priceCents: "171" } }), asked("O3", "right", {
			kind: "above-design-limit",
			design: "progressive",
			priceCents: 17100,
			limitCents: 17000,
		}));
		assert.deepEqual(rule("O3", DATES, { right: { design: "progressive", sphere: "-1", priceCents: "120" } }), unknown(
			"O3",
			"right",
			"cylinder",
		));
		assert.deepEqual(rule("O3", DATES, { right: { design: "progressive", priceCents: "75" } }), consistent("O3", "right"));
	});

	it("needs the design and the date of the quote", () =>
	{
		assert.deepEqual(rule("O3", DATES, { right: { priceCents: "40" } }), unknown("O3", "right", "design"));
		assert.deepEqual(rule("O3", {}, { right: lens("unifocal", "-1", "0", "40") }), unknown("O3", "right", "issued"));
		assert.deepEqual(rule("O3", { issued: "2019-12-31", frameCents: "45" }), [
			{ ...unknown("O3", "frame")[0], reason: "before-table" },
		]);
	});

	it("checks nothing in a line without a price", () =>
	{
		assert.deepEqual(rule("O3", DATES, { right: { design: "unifocal", sphere: "-1", cylinder: "0" } }), []);
	});
});

describe("O4, subtotal of the offer", () =>
{
	it("adds the typed prices", () =>
	{
		assert.deepEqual(rule("O4", { ...DATES, frameCents: "30", supplementsCents: "5", subtotalCents: "35" }), consistent("O4", null));
		assert.deepEqual(rule("O4", { ...DATES, frameCents: "30", subtotalCents: "40" }), asked("O4", null, {
			kind: "subtotal-differs",
			expectedCents: 3000,
			foundCents: 4000,
		}));
	});

	it("needs a line and the subtotal", () =>
	{
		assert.deepEqual(rule("O4", { ...DATES, subtotalCents: "40" }), [{ ...unknown("O4", null)[0], reason: "no-line" }]);
		assert.deepEqual(rule("O4", { ...DATES, frameCents: "30" }), unknown("O4", null, "subtotalCents"));
	});
});

describe("O5, what is left to pay", () =>
{
	it("is the subtotal less both reimbursements", () =>
	{
		const totals = { subtotalCents: "240", amoCents: "33,30", amcCents: "196,70" };
		assert.deepEqual(rule("O5", { ...DATES, ...totals, remainingCents: "10" }), consistent("O5", null));
		assert.deepEqual(rule("O5", { ...DATES, ...totals, remainingCents: "0" }), asked("O5", null, {
			kind: "remaining-differs",
			expectedCents: 1000,
			foundCents: 0,
		}));
	});

	it("names each amount that is missing", () =>
	{
		assert.deepEqual(rule("O5", { ...DATES, subtotalCents: "240" }), unknown("O5", null, "amoCents", "amcCents", "remainingCents"));
	});
});
