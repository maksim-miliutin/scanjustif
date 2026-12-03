import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { checkQuote } from "../../src/domain/dental/check.ts";
import { confirmQuote } from "../../src/domain/dental/review.ts";
import { exampleQuote } from "../../src/examples/quote.ts";

describe("fictitious dental quote", () =>
{
	const { quote, invalid } = confirmQuote(exampleQuote());
	const results = checkQuote(quote, "2026-11-30");

	it("is read in full", () =>
	{
		assert.deepEqual(invalid, []);
		assert.equal(quote.lines.length, 3);
	});

	it("shows what it is meant to show", () =>
	{
		const asked = results.filter((each) => each.status === "needs-review").map((each) => [each.line, each.ruleId]);
		const open = results.filter((each) => each.status === "incomplete").map((each) => [each.line, each.ruleId]);

		assert.deepEqual(asked, [
			[null, "D5"],
			[null, "D8-share"],
			[1, "D3a"],
			[2, "D9"],
			[2, "D8-limit"],
		]);
		// The act outside the nomenclature is in basket 3, where no limit applies.
		assert.deepEqual(open, []);
	});
});
