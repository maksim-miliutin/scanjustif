import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { LIMITS } from "../../src/domain/documents/files.ts";
import { pictureSize, scaleWithinLimit } from "../../src/domain/documents/size.ts";

describe("scaleWithinLimit", () =>
{
	it("keeps the wanted scale while the page stays small enough", () =>
	{
		assert.equal(scaleWithinLimit(595, 842, 2), 2);
	});

	it("shrinks a huge page to the pixel limit", () =>
	{
		const scale = scaleWithinLimit(14_400, 14_400, 1);

		assert.ok(Math.floor(14_400 * scale) ** 2 <= LIMITS.pixels);
		assert.ok(scale > 0.27);
	});
});

describe("pictureSize", () =>
{
	it("leaves a small photo as it is", () =>
	{
		assert.deepEqual(pictureSize(4032, 3024), { width: 4032, height: 3024 });
	});

	it("shrinks the large photos recent phones take, keeping their shape", () =>
	{
		for (const [width, height] of [[5712, 4284], [8064, 6048]] as const)
		{
			const size = pictureSize(width, height);

			assert.ok(size !== null);
			assert.ok(size.width * size.height <= LIMITS.pixels);
			assert.ok(size.width * size.height > LIMITS.pixels * 0.99);
			assert.ok(Math.abs(size.width / size.height - width / height) < 0.001);
		}
	});

	it("refuses a picture too large to open safely", () =>
	{
		assert.equal(pictureSize(10_000, 7_000), null);
	});

	it("refuses a picture without a size", () =>
	{
		assert.equal(pictureSize(0, 3024), null);
	});
});
