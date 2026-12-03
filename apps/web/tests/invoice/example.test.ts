import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { checkInvoice } from "../../src/domain/invoice/check.ts";
import { confirmInvoice } from "../../src/domain/invoice/review.ts";
import { exampleInvoice } from "../../src/examples/invoice.ts";

describe("fictitious invoice", () =>
{
	const { invoice, invalid } = confirmInvoice(exampleInvoice());
	const results = checkInvoice(invoice);

	it("is read in full", () =>
	{
		assert.deepEqual(invalid, []);
		assert.equal(invoice.lines.length, 6);
	});

	it("shows what it is meant to show", () =>
	{
		assert.deepEqual(results.map((each) => [each.line, each.ruleId, each.status]), [
			[null, "F5", "consistent"],
			[1, "F3", "needs-review"],
			[2, "F4", "consistent"],
			[3, "F2", "needs-review"],
			[4, "F2", "needs-review"],
			[5, "F1", "needs-review"],
		]);
	});
});
