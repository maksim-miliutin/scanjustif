import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { confirmHearingQuote, emptyHearingEntry } from "../../src/domain/hearing/review.ts";
import { hearingFrom } from "../support/hearing.ts";

describe("the hearing aid form", () =>
{
	it("gives null for what was not typed, never zero", () =>
	{
		const { quote, invalid } = confirmHearingQuote(emptyHearingEntry());
		assert.deepEqual(invalid, []);
		assert.deepEqual(quote.right, { fitting: null, previous: null, priceCents: null });
		assert.equal(quote.group, null);
		assert.equal(quote.suppliesCents, null);
		assert.equal(quote.validityAbsent, false);
		assert.equal(quote.prescriptionAbsent, false);
		assert.equal(quote.offerAbsent, false);
	});

	it("reads each ear, the age group and the marks of absence", () =>
	{
		const quote = hearingFrom(
			{ issued: "2026-11-20", prescribed: "2026-11-06", group: "young", suppliesCents: "12,50" },
			{ right: { fitting: "renewal", previous: "2022-11-03", priceCents: "1 400" }, left: { fitting: "first" }, absent: ["validUntil"] },
		);
		assert.deepEqual(quote.right, { fitting: "renewal", previous: "2022-11-03", priceCents: 140000 });
		assert.deepEqual(quote.left, { fitting: "first", previous: null, priceCents: null });
		assert.equal(quote.group, "young");
		assert.equal(quote.prescribed, "2026-11-06");
		assert.equal(quote.suppliesCents, 1250);
		assert.equal(quote.validityAbsent, true);
	});

	it("reads the date of the previous aid only for a renewal", () =>
	{
		const quote = hearingFrom({ issued: "2026-11-20" }, { left: { fitting: "first", previous: "2022-11-03" } });
		assert.equal(quote.left.previous, null);
	});

	it("reads dates of the same day as the quote", () =>
	{
		const quote = hearingFrom({ issued: "2026-11-20", validUntil: "2026-11-20" }, { right: { fitting: "renewal", previous: "2026-11-20" } });
		assert.equal(quote.validUntil, "2026-11-20");
		assert.equal(quote.right.previous, "2026-11-20");
	});

	it("does not read a prescription marked absent", () =>
	{
		const quote = hearingFrom({ prescribed: "2026-11-06" }, { absent: ["prescribed"] });
		assert.equal(quote.prescribed, null);
		assert.equal(quote.prescriptionAbsent, true);
	});

	it("does not read an offer marked empty", () =>
	{
		const form = emptyHearingEntry();
		form.right.priceCents = { text: "neuf cents", absent: false };
		form.right.fitting = { text: "renewal", absent: false };
		form.document.totalCents = { text: "950", absent: false };
		form.document.offer = { text: "", absent: true };
		const { quote, invalid } = confirmHearingQuote(form);
		assert.deepEqual(invalid, []);
		assert.deepEqual(quote.right, { fitting: null, previous: null, priceCents: null });
		assert.equal(quote.totalCents, null);
		assert.equal(quote.offerAbsent, true);
	});

	it("names each value that cannot be read, the quote first, then the right ear, then the left", () =>
	{
		const form = emptyHearingEntry();
		form.left.priceCents = { text: "x", absent: false };
		form.right.fitting = { text: "renewal", absent: false };
		form.right.previous = { text: "2026-12-01", absent: false };
		form.document.issued = { text: "2026-11-20", absent: false };
		form.document.validUntil = { text: "2026-11-01", absent: false };
		form.document.group = { text: "old", absent: false };
		assert.deepEqual(confirmHearingQuote(form).invalid, [
			{ ear: null, name: "validUntil" },
			{ ear: null, name: "group" },
			{ ear: "right", name: "previous" },
			{ ear: "left", name: "priceCents" },
		]);
	});
});
