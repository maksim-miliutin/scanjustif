import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { brand } from "../../src/config/brand.ts";

describe("brand", () =>
{
	it("shows under a shared link what the page says at the top", () =>
	{
		assert.equal(brand.summary, `${brand.lead} ${brand.promise}`);
	});
});
