import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { checkLine, type QuoteCheck, type RuleId } from "../../src/domain/dental/check.ts";
import type { QuoteLine } from "../../src/domain/dental/types.ts";
import { ABSENT, GOOD_LINE, quoteFrom, type LineValues } from "../support/quote.ts";

/** The results for the good line with some values changed. */
function check(changes: LineValues, quoteDate = "2026-11-20"): QuoteCheck[]
{
	const quote = quoteFrom({ quoteDate }, { ...GOOD_LINE, ...changes });

	return checkLine(quote.lines[0]!, quote.quoteDate);
}

function rule(ruleId: RuleId, changes: LineValues, quoteDate?: string)
{
	const found = check(changes, quoteDate).find((each) => each.ruleId === ruleId);
	if (found === undefined)
	{
		return null;
	}

	const { status, findings, missing, reason } = found;

	return { status, findings, missing, ...(reason === undefined ? {} : { reason }) };
}

const consistent = { status: "consistent", findings: [], missing: [] };
const asked = (...findings: object[]) => ({ status: "needs-review", findings, missing: [] });
const unknown = (...missing: string[]) => ({ status: "incomplete", findings: [], missing });

describe("a complete line", () =>
{
	it("agrees on every rule", () =>
	{
		assert.deepEqual(
			check({}).map((each) => [each.ruleId, each.status, each.line]),
			["D2", "D3a", "D3b", "D9", "D4", "D7"].map((ruleId) => [ruleId, "consistent", 1]),
		);
	});

	it("is not checked with a value that is only suggested", () =>
	{
		const quote = quoteFrom({ quoteDate: "2026-11-20" }, GOOD_LINE);
		const line: QuoteLine = {
			...quote.lines[0]!,
			feeCents: { status: "suggested", value: 99900, source: { kind: "manual" } },
		};
		const results = checkLine(line, quote.quoteDate);

		for (const ruleId of ["D2", "D3a", "D3b", "D4"] as const)
		{
			const found = results.find((each) => each.ruleId === ruleId);
			assert.equal(found?.status, "incomplete", ruleId);
			assert.deepEqual(found?.missing, ["feeCents"], ruleId);
		}
	});
});

describe("D2, what the line gives", () =>
{
	it("asks about values marked as absent", () =>
	{
		assert.deepEqual(
			rule("D2", { panier: ABSENT, base: ABSENT }),
			asked({ kind: "absent", fields: ["panier", "base"] }),
		);
	});

	it("does not ask about a value that was not typed", () =>
	{
		assert.deepEqual(rule("D2", { restCents: "" }), unknown("restCents"));
	});

	it("asks and still names what was not typed", () =>
	{
		assert.deepEqual(rule("D2", { limitCents: ABSENT, restCents: "" }), {
			status: "needs-review",
			findings: [{ kind: "absent", fields: ["limitCents"] }],
			missing: ["restCents"],
		});
	});

	it("needs no amount paid back for an act that is not reimbursed", () =>
	{
		assert.deepEqual(rule("D2", { base: "NR", amoCents: "" }), consistent);
	});

	it("needs no limit in basket 3", () =>
	{
		assert.deepEqual(rule("D2", { panier: "3", limitCents: "" }), consistent);
	});

	it("takes a limit printed as Aucun as given", () =>
	{
		assert.deepEqual(rule("D2", { limitCents: "Aucun" }), consistent);
	});
});

describe("D3a, the limit printed on the quote", () =>
{
	it("asks about a fee above it", () =>
	{
		assert.deepEqual(
			rule("D3a", { feeCents: "600" }),
			asked({ kind: "above-printed-limit", feeCents: 60000, limitCents: 56650 }),
		);
	});

	it("accepts a fee equal to it", () =>
	{
		assert.deepEqual(rule("D3a", { feeCents: "566,50" }), consistent);
	});

	it("does not apply to basket 3", () =>
	{
		assert.equal(rule("D3a", { panier: "3" }), null);
	});

	it("waits for the limit and for the basket", () =>
	{
		assert.deepEqual(rule("D3a", { limitCents: "" }), unknown("limitCents"));
		assert.deepEqual(rule("D3a", { panier: "" }), unknown("panier"));
	});

	it("asks about Aucun in a basket that has a limit", () =>
	{
		assert.deepEqual(rule("D3a", { limitCents: "aucun" }), asked({ kind: "no-printed-limit", panier: 2 }));
		assert.deepEqual(rule("D3a", { limitCents: "Aucun", panier: "4", code: "HBLD634" }), asked({
			kind: "no-printed-limit",
			panier: 4,
		}));
	});
});

describe("D3b, the official list", () =>
{
	it("asks about another basket", () =>
	{
		const found = rule("D3b", { panier: "3", limitCents: "" });

		assert.equal(found?.status, "needs-review");
		assert.deepEqual(found?.findings, [{ kind: "basket-differs", printed: 3, official: 2 }]);
		// Basket 3 has no limit, so none is missing.
		assert.deepEqual(found?.missing, []);
	});

	it("accepts a fee equal to the official limit", () =>
	{
		const found = rule("D3b", { panier: "3", limitCents: "", feeCents: "566,50" });

		assert.deepEqual(found?.findings, [{ kind: "basket-differs", printed: 3, official: 2 }]);
	});

	it("leaves a fee above a matching limit to D3a", () =>
	{
		assert.deepEqual(rule("D3b", { feeCents: "600" }), consistent);
		assert.equal(rule("D3a", { feeCents: "600" })?.status, "needs-review");
	});

	it("reports a fee above the official limit in basket 3, where D3a does not run", () =>
	{
		assert.deepEqual(rule("D3b", { panier: "3", feeCents: "600" })?.findings, [
			{ kind: "basket-differs", printed: 3, official: 2 },
			{ kind: "above-official-limit", feeCents: 60000, officialCents: 56650 },
		]);
		assert.equal(rule("D3a", { panier: "3", feeCents: "600" }), null);
	});

	it("reports a fee above the official limit when the quote prints no limit", () =>
	{
		assert.deepEqual(rule("D3b", { limitCents: "", feeCents: "600" })?.findings, [
			{ kind: "above-official-limit", feeCents: 60000, officialCents: 56650 },
		]);
	});

	it("asks about another printed limit and about a fee above the official one", () =>
	{
		assert.deepEqual(
			rule("D3b", { limitCents: "600", feeCents: "580" }),
			asked(
				{ kind: "limit-differs", printedCents: 60000, officialCents: 56650 },
				{ kind: "above-official-limit", feeCents: 58000, officialCents: 56650 },
			),
		);
	});

	it("uses the solidarity limits only when the quote says basket 4", () =>
	{
		const line = { code: "HBLD634", limitCents: "485,68", feeCents: "485,68" };

		assert.deepEqual(rule("D3b", { ...line, panier: "4" }), consistent);
		assert.deepEqual(
			rule("D3b", { ...line, panier: "1" }),
			asked({ kind: "limit-differs", printedCents: 48568, officialCents: 51500 }),
		);
	});

	it("takes the limit of the year of the quote", () =>
	{
		const line = { code: "HBLD090", panier: "1", limitCents: "140", feeCents: "140" };

		assert.deepEqual(rule("D3b", line, "2027-01-05"), consistent);
		assert.equal(rule("D3b", line, "2026-12-31")?.status, "needs-review");
	});

	it("leaves Aucun to D3a and still compares the fee with the official limit", () =>
	{
		assert.deepEqual(rule("D3b", { limitCents: "Aucun" }), consistent);
		assert.deepEqual(
			rule("D3b", { limitCents: "Aucun", feeCents: "600" }),
			asked({ kind: "above-official-limit", feeCents: 60000, officialCents: 56650 }),
		);
	});

	it("accepts an act outside the list in basket 3, where no limit applies", () =>
	{
		const free = { panier: "3", limitCents: "Aucun", deviceCents: "" };

		assert.deepEqual(rule("D3b", { ...free, code: "HBLD734" }), consistent);
		assert.deepEqual(rule("D3b", { ...free, code: "HN" }), consistent);
		assert.deepEqual(rule("D3b", { ...free, code: "HN", limitCents: "" }), consistent);
	});

	it("says when it could not compare", () =>
	{
		assert.deepEqual(rule("D3b", { code: "HBJD001" }), { ...unknown(), reason: "code-not-listed" });
		assert.deepEqual(rule("D3b", { panier: "4" }), { ...unknown(), reason: "code-not-listed" });
		assert.deepEqual(rule("D3b", {}, "2025-12-31"), { ...unknown(), reason: "before-table" });
		assert.deepEqual(rule("D3b", {}, ""), unknown("quoteDate"));
		assert.deepEqual(rule("D3b", { code: "", panier: "" }), unknown("code", "panier"));
	});
});

describe("D9, the official base", () =>
{
	it("agrees with the base of annex II", () =>
	{
		assert.deepEqual(rule("D9", {}), consistent);
	});

	it("asks about another base", () =>
	{
		assert.deepEqual(
			rule("D9", { base: "125,00" }),
			asked({ kind: "base-differs", printedCents: 12500, officialCents: 12000, year: 2026 }),
		);
	});

	it("takes the base of the year of the quote", () =>
	{
		const inlay = { code: "HBLD090", panier: "1", limitCents: "140", feeCents: "140", base: "65,00" };

		assert.deepEqual(rule("D9", inlay, "2027-01-05"), consistent);
		assert.deepEqual(
			rule("D9", inlay, "2026-12-31"),
			asked({ kind: "base-differs", printedCents: 6500, officialCents: 7000, year: 2026 }),
		);
	});

	it("asks about a base given to an act outside the nomenclature", () =>
	{
		assert.deepEqual(
			rule("D9", { code: "HN", panier: "3", limitCents: "Aucun", base: "30,00" }),
			asked({ kind: "base-outside-nomenclature", printedCents: 3000 }),
		);
	});

	it("accepts an act outside the nomenclature without a base, whatever the date", () =>
	{
		const outside = { code: "HN", panier: "3", limitCents: "Aucun", base: "NR" };

		assert.deepEqual(rule("D9", outside), consistent);
		assert.deepEqual(rule("D9", outside, ""), consistent);
		assert.deepEqual(rule("D9", { ...outside, base: "0,00" }), consistent);
		assert.deepEqual(rule("D9", { ...outside, base: "" }), unknown("base"));
	});

	// Some listed acts are paid back only for some patients, such as an implant for a child.
	it("does not compare a listed act marked not reimbursed", () =>
	{
		assert.deepEqual(rule("D9", { base: "NR" }), { ...unknown(), reason: "not-reimbursed" });
	});

	it("does not compare an act whose base depends on conditions", () =>
	{
		assert.deepEqual(rule("D9", { code: "HBLD099", base: "279,50" }), { ...unknown(), reason: "conditional" });
	});

	it("says when it could not compare", () =>
	{
		assert.deepEqual(rule("D9", { code: "HBJD999" }), { ...unknown(), reason: "base-not-listed" });
		assert.deepEqual(rule("D9", { code: "HBLD425" }), { ...unknown(), reason: "base-not-listed" });
		assert.deepEqual(rule("D9", {}, "2025-12-31"), { ...unknown(), reason: "before-table" });
		assert.deepEqual(rule("D9", {}, ""), unknown("quoteDate"));
		assert.deepEqual(rule("D9", { code: "", base: "" }), unknown("code", "base"));
		assert.deepEqual(rule("D9", { base: ABSENT }), unknown("base"));
	});
});

describe("D4, the amounts of the line", () =>
{
	it("asks about more paid back than the base", () =>
	{
		assert.deepEqual(
			rule("D4", { amoCents: "130", restCents: "420" }),
			asked({ kind: "paid-above-base", amoCents: 13000, baseCents: 12000 }),
		);
	});

	it("accepts an amount paid back equal to the base", () =>
	{
		assert.deepEqual(rule("D4", { amoCents: "120", restCents: "430" }), consistent);
	});

	it("asks about an amount paid back without a base", () =>
	{
		assert.deepEqual(rule("D4", { base: "NR" }), asked({ kind: "paid-without-base", amoCents: 7200 }));
	});

	it("accepts an act that is not reimbursed and pays nothing back", () =>
	{
		assert.deepEqual(rule("D4", { base: "NR", amoCents: "0", restCents: "550" }), consistent);
	});

	it("counts nothing paid back for an act that is not reimbursed, as D2 does", () =>
	{
		assert.deepEqual(rule("D4", { base: "NR", amoCents: "", restCents: "550" }), consistent);
		assert.deepEqual(rule("D4", { base: "NR", amoCents: ABSENT, restCents: "550" }), consistent);
		assert.deepEqual(
			rule("D4", { base: "NR", amoCents: "", restCents: "500" }),
			asked({ kind: "rest-differs", expectedCents: 55000, foundCents: 50000 }),
		);
	});

	it("asks about a device dearer than the whole fee", () =>
	{
		assert.deepEqual(
			rule("D4", { deviceCents: "550,01" }),
			asked({ kind: "device-above-fee", deviceCents: 55001, feeCents: 55000 }),
		);
	});

	it("accepts a device that makes the whole fee", () =>
	{
		assert.deepEqual(rule("D4", { deviceCents: "550" }), consistent);
	});

	it("asks about a rest that differs by one cent", () =>
	{
		assert.deepEqual(
			rule("D4", { restCents: "477,99" }),
			asked({ kind: "rest-differs", expectedCents: 47800, foundCents: 47799 }),
		);
	});

	it("never counts an empty amount as zero", () =>
	{
		assert.deepEqual(rule("D4", { amoCents: "", restCents: "550" }), unknown("amoCents"));
		assert.deepEqual(rule("D4", { amoCents: ABSENT, restCents: "550" }), unknown("amoCents"));
	});

	it("does not need the price of a device", () =>
	{
		assert.deepEqual(rule("D4", { deviceCents: "" }), consistent);
	});
});

describe("D7, the material", () =>
{
	it("asks when it is absent for a device", () =>
	{
		assert.deepEqual(rule("D7", { material: ABSENT }), asked({ kind: "no-material" }));
	});

	it("waits when it was not typed", () =>
	{
		assert.deepEqual(rule("D7", { material: "" }), unknown("material"));
	});

	it("concerns a listed act even without a device price", () =>
	{
		assert.equal(rule("D7", { deviceCents: "", material: ABSENT })?.status, "needs-review");
	});

	it("concerns an unlisted act only when a device is priced", () =>
	{
		const care = { code: "HBJD001", material: ABSENT };

		assert.equal(rule("D7", { ...care, deviceCents: "" }), null);
		assert.equal(rule("D7", { ...care, deviceCents: "0" }), null);
		assert.equal(rule("D7", care)?.status, "needs-review");
	});
});
