import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { checkHearingQuote, type HearingRuleId } from "../../src/domain/hearing/check.ts";
import type { OfferItem } from "../../src/domain/hearing/types.ts";
import { DATES, hearingFrom, TODAY, type HearingValues } from "../support/hearing.ts";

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

describe("a hearing aid quote", () =>
{
	it("checks the dates of the quote, then its offer", () =>
	{
		assert.deepEqual(checks({ ...DATES, suppliesCents: "10" }).map((each) => [each.ruleId, each.item, each.status]), [
			["A1", null, "consistent"],
			["A2", null, "consistent"],
			["A3", null, "consistent"],
		]);
	});

	it("never reports consistent for an empty quote", () =>
	{
		assert.deepEqual(checks({}).map((each) => [each.ruleId, each.status]), [
			["A1", "incomplete"],
			["A2", "incomplete"],
			["A3", "incomplete"],
		]);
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
		assert.deepEqual(checks(DATES, { right: { priceCents: "1 200" }, absent: ["offer"] }).map((each) => each.ruleId), ["A1", "A2", "A3"]);
		assert.deepEqual(rule("A3", DATES, { absent: ["offer"] }), asked("A3", null, { kind: "no-offer" }));
	});

	it("is not judged filled before a price is typed", () =>
	{
		assert.deepEqual(rule("A3", DATES), [{ ...unknown("A3", null)[0], reason: "no-line" }]);
		assert.deepEqual(rule("A3", { ...DATES, suppliesCents: "10" }), consistent("A3", null));
	});
});
