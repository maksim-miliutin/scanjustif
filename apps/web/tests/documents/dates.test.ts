import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { findDates, formatIsoDate, isIsoDate, localDay, monthsAfter } from "../../src/domain/documents/dates.ts";

function days(text: string): string[]
{
	return findDates(text).map((date) => date.iso);
}

describe("findDates", () =>
{
	it("reads the usual French numeric forms", () =>
	{
		assert.deepEqual(days("28/11/2026"), ["2026-11-28"]);
		assert.deepEqual(days("DATE 28-11-2026 12:04"), ["2026-11-28"]);
		assert.deepEqual(days("le 8.01.2026"), ["2026-01-08"]);
	});

	it("reads a month written in words", () =>
	{
		assert.deepEqual(days("28 novembre 2026"), ["2026-11-28"]);
		assert.deepEqual(days("1er décembre 2026"), ["2026-12-01"]);
		assert.deepEqual(days("3 FÉVR. 2026"), ["2026-02-03"]);
	});

	it("reads the other short month names that tickets print", () =>
	{
		assert.deepEqual(days("5 JAN 2026"), ["2026-01-05"]);
		assert.deepEqual(days("3 fév. 2026"), ["2026-02-03"]);
		assert.deepEqual(days("14 SEP 2026"), ["2026-09-14"]);
		assert.deepEqual(days("2 AOÛ 2026"), ["2026-08-02"]);
	});

	it("asks for confirmation when the year has two digits", () =>
	{
		assert.deepEqual(findDates("28/11/26"), [{ iso: "2026-11-28", doubtful: true }]);
	});

	it("drops days that are not on the calendar", () =>
	{
		assert.deepEqual(days("31/04/2026"), []);
		assert.deepEqual(days("29/02/2026"), []);
		assert.deepEqual(days("29/02/2028"), ["2028-02-29"]);
		assert.deepEqual(days("00/11/2026"), []);
		assert.deepEqual(days("12/13/2026"), []);
	});

	it("does not take phone numbers, prices or mixed separators for dates", () =>
	{
		assert.deepEqual(days("01.23.45.67.89"), []);
		assert.deepEqual(days("TOTAL 24.90"), []);
		assert.deepEqual(days("28/11-2026"), []);
	});
});

describe("isIsoDate", () =>
{
	it("accepts only a real day written as YYYY-MM-DD", () =>
	{
		assert.equal(isIsoDate("2026-11-28"), true);
		assert.equal(isIsoDate("2026-02-30"), false);
		assert.equal(isIsoDate("28/11/2026"), false);
	});
});

describe("formatIsoDate", () =>
{
	it("shows the same civil day in the French order", () =>
	{
		assert.equal(formatIsoDate("2026-01-01"), "01/01/2026");
	});
});

describe("localDay", () =>
{
	it("gives the calendar day shown where the device is", () =>
	{
		// Built from local parts, so the answer does not depend on the time zone of the test.
		assert.equal(localDay(new Date(2026, 0, 5, 0, 30)), "2026-01-05");
		assert.equal(localDay(new Date(2026, 11, 31, 23, 59)), "2026-12-31");
	});
});

describe("monthsAfter", () =>
{
	it("gives the same day some months later", () =>
	{
		assert.equal(monthsAfter("2026-11-20", 2), "2027-01-20");
		assert.equal(monthsAfter("2022-12-05", 48), "2026-12-05");
	});

	it("stops at the last day of a shorter month", () =>
	{
		assert.equal(monthsAfter("2026-12-31", 2), "2027-02-28");
		assert.equal(monthsAfter("2027-12-31", 2), "2028-02-29");
		assert.equal(monthsAfter("2028-02-29", 12), "2029-02-28");
		assert.equal(monthsAfter("2024-02-29", 48), "2028-02-29");
	});
});
