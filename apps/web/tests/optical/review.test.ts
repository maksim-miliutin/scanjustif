import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { confirmOpticalQuote, emptyOpticalEntry, parsePowerInput, stepPower } from "../../src/domain/optical/review.ts";
import { opticalFrom } from "../support/optical.ts";

describe("a power typed from the prescription", () =>
{
	it("reads signs, commas, points and plano", () =>
	{
		assert.equal(parsePowerInput("-2,25"), -225);
		assert.equal(parsePowerInput("+1.5"), 150);
		assert.equal(parsePowerInput("−0,75"), -75);
		assert.equal(parsePowerInput("- 3"), -300);
		assert.equal(parsePowerInput("0"), 0);
		assert.equal(parsePowerInput("Plan"), 0);
	});

	it("refuses what is not a quarter of a dioptre or is out of range", () =>
	{
		assert.equal(parsePowerInput("-2,10"), null);
		assert.equal(parsePowerInput("2,255"), null);
		assert.equal(parsePowerInput("40"), null);
		assert.equal(parsePowerInput("abc"), null);
	});
});

describe("a power stepped with the buttons", () =>
{
	it("moves by a quarter of a dioptre, written as on a prescription", () =>
	{
		assert.equal(stepPower("-2,25", -1), "-2,50");
		assert.equal(stepPower("+0,25", -1), "0,00");
		assert.equal(stepPower("plan", 1), "+0,25");
		assert.equal(stepPower("-0,25", 1), "0,00");
		assert.equal(stepPower("+9,75", 1), "+10,00");
	});

	it("starts from zero when the field is empty or unreadable", () =>
	{
		assert.equal(stepPower("", 1), "+0,25");
		assert.equal(stepPower("", -1), "-0,25");
		assert.equal(stepPower("abc", 1), "+0,25");
	});

	it("stays within thirty dioptres, and gives what the form reads back", () =>
	{
		assert.equal(stepPower("+30,00", 1), "+30,00");
		assert.equal(stepPower("-30,00", -1), "-30,00");
		assert.equal(parsePowerInput(stepPower("-2,25", -1)), -250);
	});
});

describe("the optical form", () =>
{
	it("gives null for what was not typed, never zero", () =>
	{
		const { quote, invalid } = confirmOpticalQuote(emptyOpticalEntry());
		assert.deepEqual(invalid, []);
		assert.equal(quote.frameCents, null);
		assert.deepEqual(quote.right, { design: null, sphere: null, cylinder: null, priceCents: null });
		assert.equal(quote.validityAbsent, false);
		assert.equal(quote.offerAbsent, false);
	});

	it("reads the lenses and the marks of absence", () =>
	{
		const quote = opticalFrom(
			{ issued: "2026-11-20", validUntil: "2027-01-20", frameCents: "30,00" },
			{ right: { design: "progressive", sphere: "-2,50", cylinder: "+0,75", priceCents: "95" }, absent: ["validUntil"] },
		);
		assert.deepEqual(quote.right, { design: "progressive", sphere: -250, cylinder: 75, priceCents: 9500 });
		assert.equal(quote.frameCents, 3000);
		// A date typed before the mark is kept on the form, not read.
		assert.equal(quote.validUntil, null);
		assert.equal(quote.validityAbsent, true);
	});

	it("does not read an offer marked empty", () =>
	{
		const form = emptyOpticalEntry();
		form.document.frameCents = { text: "trente", absent: false };
		form.left.priceCents = { text: "95", absent: false };
		form.document.offer = { text: "", absent: true };
		const { quote, invalid } = confirmOpticalQuote(form);
		assert.deepEqual(invalid, []);
		assert.equal(quote.frameCents, null);
		assert.equal(quote.left.priceCents, null);
		assert.equal(quote.offerAbsent, true);
	});

	it("names each value that cannot be read, the quote first, then the right lens, then the left", () =>
	{
		const form = emptyOpticalEntry();
		form.left.sphere = { text: "-2,1", absent: false };
		form.right.priceCents = { text: "douze", absent: false };
		form.document.subtotalCents = { text: "x", absent: false };
		form.document.issued = { text: "2026-12-10", absent: false };
		form.document.validUntil = { text: "2026-12-01", absent: false };
		assert.deepEqual(confirmOpticalQuote(form).invalid, [
			{ side: null, name: "validUntil" },
			{ side: null, name: "subtotalCents" },
			{ side: "right", name: "priceCents" },
			{ side: "left", name: "sphere" },
		]);
	});
});
