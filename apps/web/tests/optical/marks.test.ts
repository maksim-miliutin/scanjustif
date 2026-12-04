import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { checkOpticalQuote } from "../../src/domain/optical/check.ts";
import { askedFields } from "../../src/features/optical/marks.ts";
import { DATES, opticalFrom, TODAY } from "../support/optical.ts";

describe("optical fields to mark", () =>
{
	it("mark the field of each question, and only those", () =>
	{
		const quote = opticalFrom(
			{ issued: "2026-11-20", validUntil: "2026-12-31", frameCents: "45", adaptationCents: "10", subtotalCents: "1", amoCents: "0", amcCents: "0", remainingCents: "2" },
			{ right: { design: "progressive", sphere: "-3", cylinder: "-0,5", priceCents: "105" } },
		);
		assert.deepEqual([...askedFields(checkOpticalQuote(quote, TODAY))].sort(), [
			"optical-frameCents",
			"optical-remainingCents",
			"optical-right-priceCents",
			"optical-subtotalCents",
			"optical-validUntil",
		]);
	});

	it("mark the box of an offer marked empty", () =>
	{
		assert.deepEqual([...askedFields(checkOpticalQuote(opticalFrom(DATES, { absent: ["offer"] }), TODAY))], ["optical-offer"]);
	});

	it("mark nothing that is only unknown", () =>
	{
		assert.deepEqual([...askedFields(checkOpticalQuote(opticalFrom({ frameCents: "45" }), TODAY))], []);
	});
});
