import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { filterPoints } from "../../src/domain/care/filter.ts";
import { CARE_FILE } from "../support/care.ts";

const points = CARE_FILE.points;

const addresses = (found: readonly { address: string }[]) => found.map((point) => point.address);

describe("care points filter", () =>
{
	it("keeps every point when nothing is asked", () =>
	{
		assert.deepEqual(filterPoints(points, { kind: null, district: null }), points);
	});

	it("keeps the points of a kind", () =>
	{
		assert.deepEqual(addresses(filterPoints(points, { kind: "dentist", district: null })), [
			"5 Rue Fictive 75001 Paris",
			"2 Rue Imaginaire 75011 Paris",
			"4 Rue Inventée 75020 Paris",
		]);
	});

	it("keeps the points of a district", () =>
	{
		assert.deepEqual(addresses(filterPoints(points, { kind: null, district: 11 })), [
			"2 Rue Imaginaire 75011 Paris",
			"8 Rue Imaginaire 75011 Paris",
			"9 Rue Imaginaire 75011 Paris",
		]);
	});

	it("keeps the points of a kind in a district", () =>
	{
		assert.deepEqual(addresses(filterPoints(points, { kind: "optician", district: 11 })), ["8 Rue Imaginaire 75011 Paris"]);
	});

	it("finds nothing where there is nothing, and does not change the file's order", () =>
	{
		assert.deepEqual(filterPoints(points, { kind: "optician", district: 20 }), []);
		assert.deepEqual(filterPoints([...points].reverse(), { kind: null, district: null }), [...points].reverse());
	});
});
