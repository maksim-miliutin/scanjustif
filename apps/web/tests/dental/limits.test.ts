import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { c2sLimit, listedCodes, standardLimit } from "../../src/domain/dental/limits.ts";

const YEARS = [2026, 2027, 2028] as const;

describe("official fee limits", () =>
{
	it("holds every code of the three lists", () =>
	{
		const { standard, c2s } = listedCodes();
		const inBasket = (panier: 1 | 2) => standard.filter((code) => standardLimit(code, 2026)?.panier === panier);

		assert.equal(inBasket(1).length, 60);
		assert.equal(inBasket(2).length, 67);
		assert.equal(c2s.length, 62);
		assert.ok(c2s.every((code) => standard.includes(code)));
	});

	it("holds a positive whole number of cents for each year", () =>
	{
		const { standard, c2s } = listedCodes();
		const all = YEARS.flatMap((year) => [
			...standard.map((code) => standardLimit(code, year)?.cents),
			...c2s.map((code) => c2sLimit(code, year)),
		]);

		assert.equal(all.length, 567);
		assert.ok(all.every((cents) => cents !== undefined && cents !== null && Number.isInteger(cents) && cents > 0));
	});

	// Values copied from annex V and from the C2S order, not computed.
	it("matches control values of the sources", () =>
	{
		const standard = (code: string) => YEARS.map((year) => standardLimit(code, year));
		const c2s = (code: string) => YEARS.map((year) => c2sLimit(code, year));

		assert.deepEqual(standard("HBLD090").map((limit) => limit?.cents), [15000, 14000, 13000]);
		assert.deepEqual(standard("HBLD745").map((limit) => limit?.cents), [15000, 14000, 13000]);
		assert.equal(standardLimit("HBLD090", 2026)?.panier, 1);
		assert.equal(standardLimit("HBLD745", 2026)?.panier, 2);
		assert.deepEqual(c2s("HBLD090"), [13000, 13000, 13000]);
		assert.deepEqual(c2s("HBLD745"), [13000, 13000, 13000]);
		assert.deepEqual(standard("HBLD634").map((limit) => limit?.cents), [51500, 51500, 51500]);
		assert.deepEqual(c2s("HBLD634"), [48568, 50056, 51500]);
		assert.equal(standardLimit("HBLD491", 2026)?.cents, 56650);
		assert.equal(standardLimit("HBKD140", 2026)?.cents, 22660);
	});

	it("knows nothing before 2026 and keeps the 2028 limit afterwards", () =>
	{
		assert.equal(standardLimit("HBLD090", 2025), null);
		assert.equal(c2sLimit("HBLD634", 2025), null);
		assert.equal(standardLimit("HBLD090", 2031)?.cents, 13000);
		assert.equal(c2sLimit("HBLD634", 2031), 51500);
	});

	it("returns null for a code that is not listed", () =>
	{
		assert.equal(standardLimit("HBJD001", 2026), null);
		assert.equal(c2sLimit("HBLD491", 2026), null);
		assert.equal(standardLimit("toString", 2026), null);
		assert.equal(c2sLimit("constructor", 2026), null);
	});
});
