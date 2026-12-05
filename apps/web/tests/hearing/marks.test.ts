import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { checkHearingQuote } from "../../src/domain/hearing/check.ts";
import { askedFields } from "../../src/features/hearing/marks.ts";
import { DATES, hearingFrom, TODAY } from "../support/hearing.ts";

describe("hearing aid fields to mark", () =>
{
	it("mark the field of each question, and only those", () =>
	{
		const quote = hearingFrom(
			{ issued: "2026-11-20", validUntil: "2026-12-31", prescribed: "2026-11-21", group: "adult", totalCents: "1", amoCents: "0", amcCents: "0", remainingCents: "2" },
			{ right: { fitting: "renewal", previous: "2024-01-10", priceCents: "950" }, left: { fitting: "first", priceCents: "990" } },
		);
		assert.deepEqual([...askedFields(checkHearingQuote(quote, TODAY))].sort(), [
			"hearing-left-priceCents",
			"hearing-prescribed",
			"hearing-remainingCents",
			"hearing-right-previous",
			"hearing-totalCents",
			"hearing-validUntil",
		]);
	});

	it("mark the box of an offer marked empty", () =>
	{
		assert.deepEqual([...askedFields(checkHearingQuote(hearingFrom(DATES, { absent: ["offer"] }), TODAY))], ["hearing-offer"]);
	});

	it("mark nothing that is only unknown", () =>
	{
		assert.deepEqual([...askedFields(checkHearingQuote(hearingFrom({}, { right: { priceCents: "1 000" } }), TODAY))], []);
	});
});
