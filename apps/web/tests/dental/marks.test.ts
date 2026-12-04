import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { checkQuote } from "../../src/domain/dental/check.ts";
import { confirmQuote } from "../../src/domain/dental/review.ts";
import { exampleQuote } from "../../src/examples/quote.ts";
import { askedFields } from "../../src/features/dental/marks.ts";

describe("dental fields to mark", () =>
{
	it("mark the field each finding is about; the change of 2027 has none", () =>
	{
		assert.deepEqual([...askedFields(checkQuote(confirmQuote(exampleQuote()).quote, "2026-12-04"))].sort(), [
			"dental-1-feeCents",
			"dental-2-base",
			"dental-2-feeCents",
			"dental-alternatives",
		]);
	});

	it("mark the validity when it is not on the quote", () =>
	{
		const entry = exampleQuote();
		entry.document.validUntil = { text: "", absent: true };
		assert.ok(askedFields(checkQuote(confirmQuote(entry).quote, "2026-12-04")).has("dental-validUntil"));
	});
});
