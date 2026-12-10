import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { filterPoints } from "../../src/domain/care/filter.ts";
import { CARE_FILE } from "../support/care.ts";

const addresses = (found: readonly { address: string }[]) => found.map((point) => point.address);

const PARIS = CARE_FILE.points.slice(0, 8);

describe("care points filter", () =>
{
	it("keeps the points of Paris when nothing else is asked", () =>
	{
		assert.deepEqual(filterPoints(CARE_FILE, { kind: null, zone: "paris", place: null }), PARIS);
	});

	it("widens to the Grand Paris, then to the whole region", () =>
	{
		assert.deepEqual(addresses(filterPoints(CARE_FILE, { kind: null, zone: "grand-paris", place: null })), [...addresses(PARIS), "7 Rue Fictive 92100 Boulogne-Billancourt"]);
		assert.deepEqual(filterPoints(CARE_FILE, { kind: null, zone: "ile-de-france", place: null }), CARE_FILE.points);
	});

	it("keeps the points of a kind in the zone", () =>
	{
		assert.deepEqual(addresses(filterPoints(CARE_FILE, { kind: "dentist", zone: "paris", place: null })), [
			"5 Rue Fictive 75001 Paris",
			"2 Rue Imaginaire 75011 Paris",
			"4 Rue Inventée 75020 Paris",
		]);
		assert.deepEqual(addresses(filterPoints(CARE_FILE, { kind: "optician", zone: "ile-de-france", place: null })), [
			"8 Rue Imaginaire 75011 Paris",
			"3 Rue Imaginaire 78000 Versailles",
		]);
	});

	it("keeps the points of a district or a commune", () =>
	{
		assert.deepEqual(addresses(filterPoints(CARE_FILE, { kind: null, zone: "paris", place: "75111" })), [
			"2 Rue Imaginaire 75011 Paris",
			"8 Rue Imaginaire 75011 Paris",
			"9 Rue Imaginaire 75011 Paris",
		]);
		assert.deepEqual(addresses(filterPoints(CARE_FILE, { kind: "dentist", zone: "grand-paris", place: "92012" })), ["7 Rue Fictive 92100 Boulogne-Billancourt"]);
	});

	it("keeps nothing of a commune that is outside the zone, and nothing of a place the file does not name", () =>
	{
		assert.deepEqual(filterPoints(CARE_FILE, { kind: null, zone: "paris", place: "92012" }), []);
		assert.deepEqual(filterPoints(CARE_FILE, { kind: null, zone: "ile-de-france", place: "77284" }), []);
		assert.deepEqual(filterPoints({ ...CARE_FILE, places: {} }, { kind: null, zone: "ile-de-france", place: null }), []);
	});

	it("finds nothing where there is nothing, and does not change the file's order", () =>
	{
		assert.deepEqual(filterPoints(CARE_FILE, { kind: "optician", zone: "paris", place: "75120" }), []);
		const reversed = { ...CARE_FILE, points: [...CARE_FILE.points].reverse() };
		assert.deepEqual(filterPoints(reversed, { kind: null, zone: "ile-de-france", place: null }), reversed.points);
	});
});
