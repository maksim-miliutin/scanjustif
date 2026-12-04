import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { checkInvoice } from "../../src/domain/invoice/check.ts";
import { confirmInvoice } from "../../src/domain/invoice/review.ts";
import { exampleInvoice } from "../../src/examples/invoice.ts";
import { askedFields } from "../../src/features/invoice/marks.ts";

describe("invoice fields to mark", () =>
{
	it("mark the amount of each line asked about", () =>
	{
		assert.deepEqual([...askedFields(checkInvoice(confirmInvoice(exampleInvoice()).invoice))].sort(), [
			"invoice-1-amountCents",
			"invoice-3-amountCents",
			"invoice-4-amountCents",
			"invoice-5-amountCents",
		]);
	});

	it("mark the total when it differs from the lines", () =>
	{
		const entry = exampleInvoice();
		entry.document.totalCents = { text: "1,00", absent: false };
		assert.ok(askedFields(checkInvoice(confirmInvoice(entry).invoice)).has("invoice-totalCents"));
	});
});
