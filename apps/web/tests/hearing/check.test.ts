import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { checkHearingQuote, type HearingRuleId } from "../../src/domain/hearing/check.ts";
import type { OfferItem } from "../../src/domain/hearing/types.ts";
import { DATES, hearingFrom, TODAY, type AidValues, type HearingValues } from "../support/hearing.ts";

type Extra = Parameters<typeof hearingFrom>[1];

function checks(document: HearingValues, extra?: Extra, today = TODAY)
{
	return checkHearingQuote(hearingFrom(document, extra), today).map(({ ruleId, status, item, findings, missing, reason }) =>
		({ ruleId, status, item, findings, missing, ...(reason === undefined ? {} : { reason }) }));
}

function rule(ruleId: HearingRuleId, document: HearingValues, extra?: Extra, today = TODAY)
{
	return checks(document, extra, today).filter((each) => each.ruleId === ruleId);
}

const asked = (ruleId: HearingRuleId, item: OfferItem | null, ...findings: object[]) =>
	[{ ruleId, status: "needs-review", item, findings, missing: [] }];
const consistent = (ruleId: HearingRuleId, item: OfferItem | null) =>
	[{ ruleId, status: "consistent", item, findings: [], missing: [] }];
const unknown = (ruleId: HearingRuleId, item: OfferItem | null, ...missing: string[]) =>
	[{ ruleId, status: "incomplete", item, findings: [], missing }];

const first = (priceCents: string): AidValues => ({ fitting: "first", priceCents });
const ADULT: HearingValues = { ...DATES, group: "adult" };

describe("a hearing aid quote", () =>
{
	it("checks the quote, then each ear of the offer, then its totals", () =>
	{
		assert.deepEqual(
			checks(
				{ ...ADULT, suppliesCents: "10", totalCents: "1 910", amoCents: "480", amcCents: "1 430", remainingCents: "0" },
				{ right: first("950"), left: { fitting: "renewal", previous: "2022-11-03", priceCents: "950" } },
			).map((each) => [each.ruleId, each.item, each.status]),
			[
				["A1", null, "consistent"],
				["A2", null, "consistent"],
				["A3", null, "consistent"],
				["A4", "right", "consistent"],
				["A5", "right", "consistent"],
				["A4", "left", "consistent"],
				["A5", "left", "consistent"],
				["A6", null, "consistent"],
				["A7", null, "consistent"],
			],
		);
	});

	it("never reports consistent for an empty quote", () =>
	{
		assert.deepEqual(checks({}).map((each) => [each.ruleId, each.status]), [
			["A1", "incomplete"],
			["A2", "incomplete"],
			["A3", "incomplete"],
			["A6", "incomplete"],
			["A7", "incomplete"],
		]);
	});

	it("checks nothing in an ear with neither price nor fitting: one ear may be enough", () =>
	{
		assert.deepEqual(
			checks(ADULT, { right: first("950") }).map((each) => [each.ruleId, each.item]).filter(([, item]) => item !== null),
			[["A4", "right"], ["A5", "right"]],
		);
	});
});

describe("A1, validity", () =>
{
	it("accepts two months or more, up to the last day", () =>
	{
		assert.deepEqual(rule("A1", DATES), consistent("A1", null));
		assert.deepEqual(rule("A1", DATES, {}, "2027-01-20"), consistent("A1", null));
	});

	it("asks when the quote is valid less than two months, has expired, or has no date", () =>
	{
		assert.deepEqual(rule("A1", { ...DATES, validUntil: "2026-12-31" }), asked("A1", null, { kind: "short-validity", minimum: "2027-01-20" }));
		assert.deepEqual(rule("A1", DATES, {}, "2027-01-21"), asked("A1", null, { kind: "expired", validUntil: "2027-01-20" }));
		assert.deepEqual(rule("A1", { issued: "2026-11-20" }, { absent: ["validUntil"] }), asked("A1", null, { kind: "no-validity" }));
	});

	it("needs both dates", () =>
	{
		assert.deepEqual(rule("A1", { issued: "2026-11-20" }), unknown("A1", null, "validUntil"));
		assert.deepEqual(rule("A1", { validUntil: "2027-01-20" }), unknown("A1", null, "issued"));
	});
});

describe("A2, the prescription", () =>
{
	it("comes before the quote", () =>
	{
		assert.deepEqual(rule("A2", DATES), consistent("A2", null));
		assert.deepEqual(rule("A2", { ...DATES, prescribed: "2026-11-20" }), consistent("A2", null));
		assert.deepEqual(rule("A2", { ...DATES, prescribed: "2026-11-21" }), asked("A2", null, { kind: "prescription-after", prescribed: "2026-11-21" }));
	});

	it("asks when the quote gives no date of prescription", () =>
	{
		assert.deepEqual(rule("A2", { issued: "2026-11-20" }, { absent: ["prescribed"] }), asked("A2", null, { kind: "no-prescription" }));
	});

	it("needs both dates", () =>
	{
		assert.deepEqual(rule("A2", { issued: "2026-11-20" }), unknown("A2", null, "prescribed"));
		assert.deepEqual(rule("A2", { prescribed: "2026-11-06" }), unknown("A2", null, "issued"));
	});
});

describe("A3, the 100 % santé offer", () =>
{
	it("asks when the person marked it empty, and then checks nothing else in it", () =>
	{
		assert.deepEqual(checks(ADULT, { right: first("1 200"), absent: ["offer"] }).map((each) => each.ruleId), ["A1", "A2", "A3"]);
		assert.deepEqual(rule("A3", DATES, { absent: ["offer"] }), asked("A3", null, { kind: "no-offer" }));
	});

	it("is not judged filled before a price is typed", () =>
	{
		assert.deepEqual(rule("A3", DATES), [{ ...unknown("A3", null)[0], reason: "no-line" }]);
		assert.deepEqual(rule("A3", { ...DATES, suppliesCents: "10" }), consistent("A3", null));
	});
});

describe("A4, price limit of each ear", () =>
{
	it("is 950 euros from 20", () =>
	{
		assert.deepEqual(rule("A4", ADULT, { right: first("950") }), consistent("A4", "right"));
		assert.deepEqual(rule("A4", ADULT, { left: first("950,01") }), asked("A4", "left", { kind: "above-limit", priceCents: 95001, limitCents: 95000 }));
	});

	it("is 1 400 euros before 20 or for a blind person", () =>
	{
		const young = { ...DATES, group: "young" };
		assert.deepEqual(rule("A4", young, { right: first("1 400") }), consistent("A4", "right"));
		assert.deepEqual(rule("A4", young, { right: first("1 450") }), asked("A4", "right", { kind: "above-limit", priceCents: 145000, limitCents: 140000 }));
	});

	it("without the age, asks only above the higher limit", () =>
	{
		assert.deepEqual(rule("A4", DATES, { right: first("950") }), consistent("A4", "right"));
		assert.deepEqual(rule("A4", DATES, { right: first("1 000") }), unknown("A4", "right", "group"));
		assert.deepEqual(rule("A4", DATES, { right: first("1 400") }), unknown("A4", "right", "group"));
		assert.deepEqual(rule("A4", DATES, { right: first("1 400,01") }), asked("A4", "right", {
			kind: "above-highest-limit",
			priceCents: 140001,
			limitCents: 140000,
		}));
	});

	it("needs the date of the quote, and compares none before 2021", () =>
	{
		assert.deepEqual(rule("A4", { group: "adult" }, { right: first("950") }), unknown("A4", "right", "issued"));
		assert.deepEqual(rule("A4", { issued: "2020-12-31", group: "adult" }, { right: first("1 000") }), [
			{ ...unknown("A4", "right")[0], reason: "before-table" },
		]);
		assert.deepEqual(rule("A4", { issued: "2021-01-01", group: "adult" }, { right: first("1 000") }), asked("A4", "right", {
			kind: "above-limit",
			priceCents: 100000,
			limitCents: 95000,
		}));
	});

	it("leaves the supplies out: batteries and accessories have no limit for everyone", () =>
	{
		assert.deepEqual(rule("A4", { ...ADULT, suppliesCents: "2 000" }), []);
	});
});

describe("A5, renewal after four years", () =>
{
	const renewal = (previous: string): AidValues => ({ fitting: "renewal", previous, priceCents: "950" });

	it("agrees from four years after the previous aid of that ear", () =>
	{
		assert.deepEqual(rule("A5", ADULT, { right: renewal("2022-11-20") }), consistent("A5", "right"));
		assert.deepEqual(rule("A5", ADULT, { right: renewal("2022-11-21") }), asked("A5", "right", {
			kind: "early-renewal",
			previous: "2022-11-21",
			allowedFrom: "2026-11-21",
		}));
	});

	it("counts four years from the 29th of February to the next 29th", () =>
	{
		assert.deepEqual(rule("A5", { issued: "2028-02-29" }, { left: renewal("2024-02-29") }), consistent("A5", "left"));
		assert.deepEqual(rule("A5", { issued: "2028-02-28" }, { left: renewal("2024-02-29") }), asked("A5", "left", {
			kind: "early-renewal",
			previous: "2024-02-29",
			allowedFrom: "2028-02-29",
		}));
	});

	it("has no delay for a first fitting", () =>
	{
		assert.deepEqual(rule("A5", ADULT, { right: first("950") }), consistent("A5", "right"));
	});

	it("needs the kind of fitting, the date of the previous aid and that of the quote", () =>
	{
		assert.deepEqual(rule("A5", ADULT, { right: { priceCents: "950" } }), unknown("A5", "right", "fitting"));
		assert.deepEqual(rule("A5", ADULT, { right: { fitting: "renewal" } }), unknown("A5", "right", "previous"));
		assert.deepEqual(rule("A5", {}, { right: renewal("2022-11-20") }), unknown("A5", "right", "issued"));
	});
});

describe("A6, total of the offer", () =>
{
	it("adds both ears and the supplies", () =>
	{
		const both = { right: first("950"), left: first("950") };
		assert.deepEqual(rule("A6", { ...ADULT, suppliesCents: "10", totalCents: "1 910" }, both), consistent("A6", null));
		assert.deepEqual(rule("A6", { ...ADULT, totalCents: "1 950" }, both), asked("A6", null, { kind: "total-differs", expectedCents: 190000, foundCents: 195000 }));
	});

	it("needs a line and the total", () =>
	{
		assert.deepEqual(rule("A6", { ...ADULT, totalCents: "950" }), [{ ...unknown("A6", null)[0], reason: "no-line" }]);
		assert.deepEqual(rule("A6", ADULT, { right: first("950") }), unknown("A6", null, "totalCents"));
	});
});

describe("A7, what is left to pay", () =>
{
	it("is the total less both reimbursements", () =>
	{
		const totals = { totalCents: "950", amoCents: "240", amcCents: "710" };
		assert.deepEqual(rule("A7", { ...ADULT, ...totals, remainingCents: "0" }), consistent("A7", null));
		assert.deepEqual(rule("A7", { ...ADULT, ...totals, remainingCents: "10" }), asked("A7", null, { kind: "remaining-differs", expectedCents: 0, foundCents: 1000 }));
	});

	it("names each amount that is missing", () =>
	{
		assert.deepEqual(rule("A7", { ...ADULT, totalCents: "950" }), unknown("A7", null, "amoCents", "amcCents", "remainingCents"));
	});
});
