import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { findAmounts, formatCents, isLoneAmount, parseAmountInput } from "../../src/domain/documents/money.ts";

function cents(text: string): number[]
{
	return findAmounts(text).map((amount) => amount.cents);
}

describe("findAmounts", () =>
{
	it("reads a French amount as whole cents", () =>
	{
		assert.deepEqual(cents("TOTAL TTC 24,90 €"), [2490]);
	});

	it("reads thousands grouped by any kind of space", () =>
	{
		assert.deepEqual(cents("1 234,56 EUR"), [123456]);
		assert.deepEqual(cents("1 234,56 €"), [123456]);
		assert.deepEqual(cents("1 234,56 €"), [123456]);
	});

	it("reads a decimal point and a comma split into separate tokens", () =>
	{
		assert.deepEqual(cents("TOTAL 24.90"), [2490]);
		assert.deepEqual(cents("TOTAL 24 , 90"), [2490]);
	});

	it("keeps a printed zero and a printed minus sign", () =>
	{
		assert.deepEqual(cents("TOTAL TTC 0,00 €"), [0]);
		assert.deepEqual(cents("REMISE -5,00 €"), [-500]);
		assert.ok(Object.is(findAmounts("-0,00")[0]?.cents, 0));
	});

	it("does not take dates, phone numbers, rates or weights for money", () =>
	{
		assert.deepEqual(cents("28.11.2026"), []);
		assert.deepEqual(cents("Tel 01.23.45.67.89"), []);
		assert.deepEqual(cents("TVA 20,00 %"), []);
		assert.deepEqual(cents("0,456 kg"), []);
	});

	it("does not glue a terminal number to the amount after it", () =>
	{
		assert.deepEqual(cents("CB 1234 24,90"), [2490]);
	});

	it("marks digits guessed from look-alike letters as doubtful", () =>
	{
		assert.deepEqual(findAmounts("TOTAL TTC 24,9O €"), [{ cents: 2490, doubtful: true }]);
		assert.deepEqual(findAmounts("TOTAL TTC 1B,50 €"), [{ cents: 1850, doubtful: true }]);
		assert.deepEqual(findAmounts("TOTAL TTC 24,90EUR"), [{ cents: 2490, doubtful: false }]);
	});

	it("leaves ordinary words alone", () =>
	{
		assert.deepEqual(cents("BIO OBLIGATOIRE"), []);
	});
});

describe("isLoneAmount", () =>
{
	it("accepts a line holding one amount and nothing else", () =>
	{
		assert.equal(isLoneAmount("  24,90 € "), true);
		assert.equal(isLoneAmount("PAIN 3,20 €"), false);
		assert.equal(isLoneAmount("24,90 3,20"), false);
	});
});

describe("parseAmountInput", () =>
{
	it("accepts what a person would type", () =>
	{
		assert.equal(parseAmountInput("24,90"), 2490);
		assert.equal(parseAmountInput("24.9"), 2490);
		assert.equal(parseAmountInput("24"), 2400);
		assert.equal(parseAmountInput(" 1 234,56 € "), 123456);
		assert.equal(parseAmountInput("0"), 0);
	});

	it("rejects anything it would have to guess", () =>
	{
		for (const text of ["", "-1", "24,905", "24,9O", "12 34", "abc", "1234567890"])
		{
			assert.equal(parseAmountInput(text), null, text);
		}
	});
});

describe("formatCents", () =>
{
	it("writes cents the French way without floating point", () =>
	{
		assert.equal(formatCents(2490, "EUR"), "24,90 €");
		assert.equal(formatCents(5), "0,05");
		assert.equal(formatCents(-500, "CHF"), "-5,00 CHF");
		assert.equal(formatCents(123456), "1 234,56");
	});

	it("produces text that reads back to the same cents", () =>
	{
		for (const value of [0, 1, 99, 100, 2490, 123456, 99999999999])
		{
			assert.equal(parseAmountInput(formatCents(value)), value);
		}
	});
});
