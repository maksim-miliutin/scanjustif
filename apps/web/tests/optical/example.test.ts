import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { checkOpticalQuote } from "../../src/domain/optical/check.ts";
import { confirmOpticalQuote } from "../../src/domain/optical/review.ts";
import { exampleOpticalQuote } from "../../src/examples/optical.ts";

describe("fictitious optical quote", () =>
{
	const { quote, invalid } = confirmOpticalQuote(exampleOpticalQuote());

	it("is read in full", () =>
	{
		assert.deepEqual(invalid, []);
		assert.equal(quote.left.cylinder, -50);
	});

	it("shows what it is meant to show while it is valid", () =>
	{
		assert.deepEqual(checkOpticalQuote(quote, "2026-12-04").map((each) => [each.ruleId, each.item, each.status]), [
			["O1", null, "consistent"],
			["O2", null, "consistent"],
			["O3", "frame", "consistent"],
			["O3", "right", "consistent"],
			["O3", "left", "needs-review"],
			["O4", null, "consistent"],
			["O5", null, "consistent"],
		]);
	});
});
