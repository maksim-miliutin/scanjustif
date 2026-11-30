import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { drawPlan, setCrop, turn, UNCHANGED, type Adjustment, type DrawPlan } from "../../src/domain/documents/adjust.ts";

const crop = (top: number, right: number, bottom: number, left: number) => ({ top, right, bottom, left });

/** Where a point of the source lands in the prepared picture. */
function lands({ matrix: [a, b, c, d, e, f] }: DrawPlan, x: number, y: number)
{
	return [a * x + c * y + e, b * x + d * y + f];
}

const plan = (adjustment: Partial<Adjustment>) => drawPlan(200, 100, { ...UNCHANGED, ...adjustment });

describe("drawPlan", () =>
{
	it("leaves an unchanged picture as it is", () =>
	{
		assert.deepEqual(plan({}), { width: 200, height: 100, matrix: [1, 0, 0, 1, 0, 0] });
	});

	it("turns a quarter clockwise", () =>
	{
		const turned = plan({ turns: 1 });

		assert.deepEqual([turned.width, turned.height], [100, 200]);
		assert.deepEqual(lands(turned, 0, 0), [100, 0]);
		assert.deepEqual(lands(turned, 0, 100), [0, 0]);
		assert.deepEqual(lands(turned, 200, 100), [0, 200]);
	});

	it("turns upside down and the other quarter", () =>
	{
		assert.deepEqual(lands(plan({ turns: 2 }), 0, 0), [200, 100]);
		assert.deepEqual(lands(plan({ turns: 3 }), 0, 0), [0, 200]);
		assert.deepEqual(lands(plan({ turns: 3 }), 200, 0), [0, 0]);
	});

	it("cuts shares of the picture as it is shown", () =>
	{
		const cut = plan({ crop: crop(10, 0, 0, 25) });

		assert.deepEqual([cut.width, cut.height], [150, 90]);
		assert.deepEqual(lands(cut, 50, 10), [0, 0]);
	});

	it("cuts after turning", () =>
	{
		const cut = plan({ turns: 1, crop: crop(50, 0, 0, 0) });

		assert.deepEqual([cut.width, cut.height], [100, 100]);
		assert.deepEqual(lands(cut, 100, 100), [0, 0]);
	});

	it("never makes an empty picture", () =>
	{
		const tiny = drawPlan(3, 3, { turns: 0, crop: crop(90, 90, 0, 0) });

		assert.deepEqual([tiny.width, tiny.height], [1, 1]);
	});
});

describe("setCrop", () =>
{
	it("keeps at least a tenth of the picture", () =>
	{
		assert.deepEqual(setCrop(crop(0, 0, 50, 0), "top", 60), crop(60, 0, 30, 0));
		assert.deepEqual(setCrop(crop(0, 0, 50, 0), "top", 120), crop(90, 0, 0, 0));
		assert.deepEqual(setCrop(crop(0, 40, 0, 0), "left", 30), crop(0, 40, 0, 30));
	});

	it("treats a meaningless value as no cut", () =>
	{
		assert.deepEqual(setCrop(crop(5, 0, 0, 0), "top", Number.NaN), crop(0, 0, 0, 0));
		assert.deepEqual(setCrop(crop(0, 0, 0, 0), "right", -3), crop(0, 0, 0, 0));
	});
});

describe("turn", () =>
{
	it("carries the cut along with the picture", () =>
	{
		const start: Adjustment = { turns: 0, crop: crop(1, 2, 3, 4) };

		assert.deepEqual(turn(start, "right"), { turns: 1, crop: crop(4, 1, 2, 3) });
		assert.deepEqual(turn(start, "left"), { turns: 3, crop: crop(2, 3, 4, 1) });
		assert.deepEqual(turn(turn(start, "right"), "left"), start);
	});
});
