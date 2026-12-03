import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { checkQuote, type RuleId } from "../../src/domain/dental/check.ts";
import { ABSENT, GOOD_LINE, quoteFrom, type DocumentValues, type LineValues } from "../support/quote.ts";

const TODAY = "2026-11-30";

/** A quote of one good line, valid within 2026 and complete. */
const DOCUMENT: DocumentValues = {
	quoteDate: "2026-11-20",
	validUntil: "2026-12-31",
	madeIn: "ue",
	subcontracting: "none",
	alternatives: "yes",
	totalFeeCents: "550",
	totalBaseCents: "120",
	totalAmoCents: "72",
	totalRestCents: "478",
};

function check(document: DocumentValues = {}, ...lines: LineValues[])
{
	const given = lines.length > 0 ? lines : [GOOD_LINE];

	return checkQuote(quoteFrom({ ...DOCUMENT, ...document }, ...given), TODAY);
}

function rule(ruleId: RuleId, document?: DocumentValues, ...lines: LineValues[])
{
	return check(document, ...lines)
		.filter((each) => each.ruleId === ruleId)
		.map(({ status, findings, missing, reason }) =>
			({ status, findings, missing, ...(reason === undefined ? {} : { reason }) }));
}

const consistent = [{ status: "consistent", findings: [], missing: [] }];
const asked = (...findings: object[]) => [{ status: "needs-review", findings, missing: [] }];
const unknown = (...missing: string[]) => [{ status: "incomplete", findings: [], missing }];

describe("a complete quote", () =>
{
	it("lists the document first, then the lines, and agrees everywhere", () =>
	{
		assert.deepEqual(
			check().map((each) => [each.line, each.ruleId, each.status]),
			[
				...["D1", "D5", "D6", "D4-total"].map((ruleId) => [null, ruleId, "consistent"]),
				...["D2", "D3a", "D3b", "D9", "D4", "D7"].map((ruleId) => [1, ruleId, "consistent"]),
			],
		);
	});

	it("never reports consistent for an empty quote", () =>
	{
		const results = checkQuote(quoteFrom({}), TODAY);

		assert.ok(results.length > 0);
		assert.deepEqual(results.filter((each) => each.status !== "incomplete"), []);
		assert.equal(results.find((each) => each.ruleId === "D2")?.reason, "no-line");
	});

	it("compares nothing with totals when no line was typed", () =>
	{
		const results = checkQuote(quoteFrom(DOCUMENT), TODAY);
		const totals = results.find((each) => each.ruleId === "D4-total");

		assert.deepEqual([totals?.status, totals?.reason, totals?.findings], ["incomplete", "no-line", []]);
	});
});

describe("D1, validity", () =>
{
	it("accepts a quote that ends today", () =>
	{
		assert.deepEqual(rule("D1", { validUntil: TODAY }), consistent);
	});

	it("asks about a past date", () =>
	{
		assert.deepEqual(
			rule("D1", { validUntil: "2026-11-29" }),
			asked({ kind: "expired", validUntil: "2026-11-29" }),
		);
	});

	it("asks when the quote gives none, and waits when none was typed", () =>
	{
		assert.deepEqual(rule("D1", { validUntil: ABSENT }), asked({ kind: "no-validity" }));
		assert.deepEqual(rule("D1", { validUntil: "" }), unknown("validUntil"));
	});
});

describe("D5, alternatives", () =>
{
	it("asks when a basket 2 or 3 act comes without any", () =>
	{
		assert.deepEqual(rule("D5", { alternatives: "no" }), asked({ kind: "no-alternative" }));
		assert.deepEqual(
			rule("D5", { alternatives: "no" }, { ...GOOD_LINE, panier: "3" }),
			asked({ kind: "no-alternative" }),
		);
	});

	it("does not apply to baskets 1 and 4", () =>
	{
		assert.deepEqual(rule("D5", { alternatives: "no" }, { panier: "1" }, { panier: "4" }), []);
	});

	it("waits for the answer and for every basket", () =>
	{
		assert.deepEqual(rule("D5", { alternatives: "" }), unknown("alternatives"));
		assert.deepEqual(rule("D5", { alternatives: "no" }, { panier: "1" }, { tooth: "26" }), unknown("panier"));
	});
});

describe("D6, manufacture", () =>
{
	it("asks about each gap the quote leaves", () =>
	{
		assert.deepEqual(
			rule("D6", { madeIn: ABSENT, subcontracting: "unplaced" }),
			asked({ kind: "no-manufacture-place" }, { kind: "subcontracting-without-place" }),
		);
		assert.deepEqual(rule("D6", { subcontracting: ABSENT }), asked({ kind: "no-subcontracting-answer" }));
	});

	it("accepts a place outside the EU", () =>
	{
		assert.deepEqual(rule("D6", { madeIn: "hors-ue", subcontracting: "hors-ue" }), consistent);
	});

	it("waits when nothing was typed", () =>
	{
		assert.deepEqual(rule("D6", { madeIn: "", subcontracting: "" }), unknown("madeIn", "subcontracting"));
	});
});

describe("D4, the totals", () =>
{
	const notReimbursed = { ...GOOD_LINE, base: "NR", amoCents: "0", restCents: "550" };

	it("adds the lines and leaves an act that is not reimbursed out of the base", () =>
	{
		const totals = { totalFeeCents: "1100", totalBaseCents: "120", totalAmoCents: "72", totalRestCents: "1028" };

		assert.deepEqual(rule("D4-total", totals, GOOD_LINE, notReimbursed), consistent);
	});

	it("counts nothing paid back for an act that is not reimbursed when none was typed", () =>
	{
		const totals = { totalFeeCents: "1100", totalBaseCents: "120", totalAmoCents: "72", totalRestCents: "1028" };

		assert.deepEqual(rule("D4-total", totals, GOOD_LINE, { ...notReimbursed, amoCents: "" }), consistent);
		assert.deepEqual(rule("D4-total", totals, GOOD_LINE, { ...notReimbursed, amoCents: ABSENT }), consistent);
	});

	it("names each total that differs", () =>
	{
		assert.deepEqual(
			rule("D4-total", { totalFeeCents: "560", totalRestCents: "478,01" }),
			asked(
				{ kind: "total-differs", name: "totalFeeCents", expectedCents: 55000, foundCents: 56000 },
				{ kind: "total-differs", name: "totalRestCents", expectedCents: 47800, foundCents: 47801 },
			),
		);
	});

	it("waits for a total and for every amount of its column", () =>
	{
		assert.deepEqual(rule("D4-total", { totalBaseCents: "" }), unknown("totalBaseCents"));
		assert.deepEqual(
			rule("D4-total", {}, { ...GOOD_LINE, amoCents: "" }),
			unknown("amoCents"),
		);
		assert.deepEqual(rule("D4-total", {}, { ...GOOD_LINE, restCents: "" }), unknown("restCents"));
	});

	it("still compares the other columns", () =>
	{
		const [found] = rule("D4-total", { totalFeeCents: "560" }, { ...GOOD_LINE, amoCents: "" });

		assert.equal(found?.status, "needs-review");
		assert.deepEqual(found?.missing, ["amoCents"]);
	});
});

describe("D8, a quote that reaches into 2027", () =>
{
	const later = { validUntil: "2027-01-01" };
	const inlay = { ...GOOD_LINE, code: "HBLD090", panier: "1", limitCents: "150", feeCents: "150" };

	it("asks about reimbursement for baskets 2 and 3", () =>
	{
		assert.deepEqual(rule("D8-share", later), asked({ kind: "share-changes" }));
		assert.deepEqual(rule("D8-share", later, { panier: "3" }), asked({ kind: "share-changes" }));
		assert.deepEqual(rule("D8-share", later, { panier: "1" }, { panier: "4" }), []);
	});

	it("says nothing about a quote that stays in 2026 or starts in 2027", () =>
	{
		assert.deepEqual(rule("D8-share", { validUntil: "2026-12-31" }), []);
		assert.deepEqual(rule("D8-share", { quoteDate: "2027-01-04", validUntil: "2027-06-30" }), []);
		assert.deepEqual(rule("D8-limit", { validUntil: "2026-12-31" }, inlay), []);
	});

	it("waits for the two dates", () =>
	{
		assert.deepEqual(rule("D8-share", { validUntil: ABSENT }), unknown("validUntil"));
		assert.deepEqual(rule("D8-share", { quoteDate: "", ...later }), unknown("quoteDate"));
	});

	it("asks about a fee above a limit that falls", () =>
	{
		assert.deepEqual(
			rule("D8-limit", later, inlay),
			asked({ kind: "limit-falls", feeCents: 15000, limitCents: 15000, nextCents: 14000 }),
		);
		assert.equal(rule("D8-limit", later, { ...inlay, code: "HBLD745", panier: "2" })[0]?.status, "needs-review");
	});

	it("says nothing about a fee that stays within the next limit", () =>
	{
		assert.deepEqual(rule("D8-limit", later, { ...inlay, feeCents: "140" }), []);
	});

	it("says nothing about basket 4 or about a limit that does not fall", () =>
	{
		assert.deepEqual(rule("D8-limit", later, { ...inlay, panier: "4" }), []);
		assert.deepEqual(rule("D8-limit", later, GOOD_LINE), []);
		assert.deepEqual(rule("D8-limit", later, { ...GOOD_LINE, feeCents: "600" }), []);
	});

	it("waits for the fee, the basket and the dates", () =>
	{
		assert.deepEqual(rule("D8-limit", later, { ...inlay, feeCents: "" }), unknown("feeCents"));
		assert.deepEqual(rule("D8-limit", later, { ...inlay, panier: "" }), unknown("panier"));
		assert.deepEqual(rule("D8-limit", { validUntil: "" }, inlay), unknown("validUntil"));
	});
});

describe("a worked example of the 2019 guide to the form", () =>
{
	// "Exemple 5" of the guide by Les Chirurgiens-Dentistes de France, 19 December 2019,
	// page 109. Amounts as printed. The rest of each line is the fee minus the amount paid
	// back, as page 85 of the same guide defines it. Dated 2026 here, so that the list applies.
	const free = { panier: "3", limitCents: "Aucun" };
	const lines: LineValues[] = [
		{ ...free, code: "LBLD015", feeCents: "800,00", base: "NR", amoCents: "0,00", restCents: "800,00" },
		{ ...free, code: "LAPB002", feeCents: "200,00", base: "NR", amoCents: "0,00", restCents: "200,00" },
		{ ...free, code: "HBLD012", feeCents: "300,00", base: "NR", amoCents: "0,00", restCents: "300,00" },
		{ ...free, code: "HBLD418", feeCents: "650,00", base: "107,50", amoCents: "75,25", restCents: "574,75" },
	];
	const totals = {
		totalFeeCents: "1 950,00",
		totalBaseCents: "107,50",
		totalAmoCents: "75,25",
		totalRestCents: "1 874,75",
	};

	it("agrees on every line and on every total", () =>
	{
		const results = check(totals, ...lines.map((line) => ({ ...line, material: "2" })));
		const ofLines = results.filter((each) => each.line !== null);

		assert.deepEqual(rule("D4-total", totals, ...lines), consistent);
		// The implant acts are listed but marked NR, as for an adult; HBLD012 is no longer listed.
		assert.deepEqual(
			ofLines.filter((each) => each.status !== "consistent").map((each) => [each.line, each.ruleId, each.reason]),
			[[1, "D9", "not-reimbursed"], [2, "D9", "not-reimbursed"], [3, "D9", "base-not-listed"]],
		);
		assert.deepEqual(
			ofLines.filter((each) => each.line === 4).map((each) => [each.ruleId, each.status]),
			[["D2", "consistent"], ["D3b", "consistent"], ["D9", "consistent"], ["D4", "consistent"]],
		);
	});
});
