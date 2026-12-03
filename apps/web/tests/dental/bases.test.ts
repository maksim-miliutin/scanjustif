import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { listedBaseCodes, officialBase } from "../../src/domain/dental/bases.ts";

const YEARS = [2026, 2027, 2028] as const;

/** The nine acts marked with asterisks in annex II. */
const CONDITIONAL = [
	"HBFD007",
	"HBJA003",
	"HBJA171",
	"HBJA634",
	"HBLD006",
	"HBLD010",
	"HBLD011",
	"HBLD099",
	"HBLD426",
];

describe("official bases of reimbursement", () =>
{
	it("holds every act of annex II that has a base from 2026", () =>
	{
		const codes = listedBaseCodes();

		assert.equal(codes.length, 706);
		assert.equal(new Set(codes).size, 706);
		assert.ok(codes.every((code) => /^[A-Z]{4}\d{3}$/.test(code)));
	});

	it("holds a positive whole number of cents for each year of each unconditional act", () =>
	{
		const all = listedBaseCodes()
			.filter((code) => !CONDITIONAL.includes(code))
			.flatMap((code) => YEARS.map((year) => officialBase(code, year)));

		assert.equal(all.length, 697 * 3);
		assert.ok(all.every((cents) => typeof cents === "number" && Number.isInteger(cents) && cents > 0));
	});

	// Values copied from annex II, not computed.
	it("matches control values of the source", () =>
	{
		const bases = (code: string) => YEARS.map((year) => officialBase(code, year));

		assert.deepEqual(bases("HBLD090"), [7000, 6500, 6000]);
		assert.deepEqual(bases("HBLD745"), [7000, 6500, 6000]);
		assert.deepEqual(bases("HBLD491"), [12000, 12000, 12000]);
		assert.deepEqual(bases("HBLD418"), [10750, 10750, 10750]);
		assert.deepEqual(bases("HBJD001"), [2892, 2892, 2892]);
		assert.deepEqual(bases("HBKD140"), [12040, 12040, 12040]);
		assert.deepEqual(bases("LBLD015"), [42218, 42218, 42218]);
	});

	it("does not give a base for the acts that annex II sets conditions on", () =>
	{
		const marked = listedBaseCodes().filter((code) => officialBase(code, 2026) === "conditional");

		assert.deepEqual(marked, CONDITIONAL);
	});

	it("knows nothing before 2026 and keeps the 2028 base afterwards", () =>
	{
		assert.equal(officialBase("HBLD090", 2025), null);
		assert.equal(officialBase("HBLD099", 2025), null);
		assert.equal(officialBase("HBLD090", 2031), 6000);
		assert.equal(officialBase("HBLD099", 2031), "conditional");
	});

	it("returns null for a code that is not listed", () =>
	{
		// Annex II gives HBLD425 no base from 2026.
		assert.equal(officialBase("HBLD425", 2026), null);
		assert.equal(officialBase("HBLD012", 2026), null);
		assert.equal(officialBase("HN", 2026), null);
		assert.equal(officialBase("toString", 2026), null);
		assert.equal(officialBase("constructor", 2026), null);
	});
});
