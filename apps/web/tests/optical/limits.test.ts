import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { lensLimit, lensLimitRange, listedLensCodes } from "../../src/domain/optical/limits.ts";

describe("class A lens limits", () =>
{
	it("hold the 90 lenses of the LPP list, each code once", () =>
	{
		const codes = listedLensCodes();
		assert.equal(codes.length, 90);
		assert.equal(new Set(codes).size, 90);
	});

	it("give a plano single vision lens the limit of the neutral lens", () =>
	{
		assert.equal(lensLimit("unifocal", 0, 0), 2000);
	});

	it("count the upper edge of a step in the step", () =>
	{
		assert.equal(lensLimit("unifocal", -100, 0), 3250);
		assert.equal(lensLimit("unifocal", -200, 0), 3250);
		assert.equal(lensLimit("unifocal", -225, 0), 3750);
		assert.equal(lensLimit("unifocal", 400, 0), 3750);
		assert.equal(lensLimit("unifocal", -1200, 0), 9750);
		assert.equal(lensLimit("unifocal", -1300, 0), 9750);
	});

	it("sort a minus sphere with a cylinder by the sphere, and a high cylinder apart", () =>
	{
		assert.equal(lensLimit("unifocal", -300, 100), 4250);
		assert.equal(lensLimit("unifocal", -500, 450), 6750);
		assert.equal(lensLimit("progressive", -1000, 500), 17000);
	});

	it("sort a plus sphere with a cylinder by the sphere plus the cylinder", () =>
	{
		assert.equal(lensLimit("unifocal", 100, 150), 4250);
		assert.equal(lensLimit("progressive", 1300, 100), 14500);
	});

	it("writes a minus cylinder the other way first, as the LPP does", () =>
	{
		// -1,00 (-1,00) is -2,00 (+1,00).
		assert.equal(lensLimit("unifocal", -100, -100), 3750);
		// +3,00 (-1,00) is +2,00 (+1,00): S is 3,00.
		assert.equal(lensLimit("unifocal", 300, -100), 4250);
		// -2,00 (-1,00) is -3,00 (+1,00), past the first step.
		assert.equal(lensLimit("unifocal", -200, -100), 4250);
		// +2,00 (-0,50) is +1,50 (+0,50): S is 2,00, still the first step.
		assert.equal(lensLimit("unifocal", 200, -50), 3750);
	});

	it("treat a plano multifocal or progressive lens as the first step", () =>
	{
		assert.equal(lensLimit("multifocal", 0, 0), 4500);
		assert.equal(lensLimit("progressive", 0, 0), 7500);
	});

	it("give the range of a design when the correction is not known", () =>
	{
		assert.deepEqual(lensLimitRange("unifocal"), { lowestCents: 2000, highestCents: 11750 });
		assert.deepEqual(lensLimitRange("multifocal"), { lowestCents: 4500, highestCents: 13000 });
		assert.deepEqual(lensLimitRange("progressive"), { lowestCents: 7500, highestCents: 17000 });
	});
});
