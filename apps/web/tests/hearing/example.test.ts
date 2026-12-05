import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { checkHearingQuote } from "../../src/domain/hearing/check.ts";
import { confirmHearingQuote } from "../../src/domain/hearing/review.ts";
import { exampleHearingQuote } from "../../src/examples/hearing.ts";

describe("fictitious hearing aid quote", () =>
{
	const { quote, invalid } = confirmHearingQuote(exampleHearingQuote());

	it("is read in full", () =>
	{
		assert.deepEqual(invalid, []);
		assert.equal(quote.right.fitting, "renewal");
		assert.equal(quote.group, "adult");
	});

	it("shows what it is meant to show while it is valid", () =>
	{
		assert.deepEqual(checkHearingQuote(quote, "2026-12-05").map((each) => [each.ruleId, each.item, each.status]), [
			["A1", null, "consistent"],
			["A2", null, "consistent"],
			["A3", null, "consistent"],
			["A4", "right", "consistent"],
			["A5", "right", "consistent"],
			["A4", "left", "needs-review"],
			["A5", "left", "consistent"],
			["A6", null, "consistent"],
			["A7", null, "consistent"],
		]);
	});
});
