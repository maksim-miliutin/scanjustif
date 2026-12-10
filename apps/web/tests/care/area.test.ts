import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { boxOf, PARIS_BOX } from "../../src/domain/care/area.ts";
import { CARE_FILE } from "../support/care.ts";

describe("the box of the map", () =>
{
	it("holds every address of the care points in Paris, with room to spare", () =>
	{
		assert.ok(PARIS_BOX.west < PARIS_BOX.east && PARIS_BOX.south < PARIS_BOX.north);
		for (const point of CARE_FILE.points.filter((each) => each.place.startsWith("75")))
		{
			assert.ok(point.lon > PARIS_BOX.west && point.lon < PARIS_BOX.east, point.address);
			assert.ok(point.lat > PARIS_BOX.south && point.lat < PARIS_BOX.north, point.address);
		}
	});

	it("is a frame that holds the twenty districts of Paris", () =>
	{
		// The extremes of the city, to a thousandth of a degree: the Bois de Boulogne to the
		// west, the Bois de Vincennes to the east, the Porte de la Chapelle to the north.
		assert.ok(PARIS_BOX.west < 2.224 && PARIS_BOX.east > 2.47);
		assert.ok(PARIS_BOX.south < 48.815 && PARIS_BOX.north > 48.903);
	});
});

describe("boxOf", () =>
{
	it("finds nothing in no points", () =>
	{
		assert.equal(boxOf([]), null);
	});

	it("is the smallest box that holds the points, whatever their order", () =>
	{
		const points = [
			{ lat: 48.86, lon: 2.35 },
			{ lat: 48.82, lon: 2.4 },
			{ lat: 48.9, lon: 2.3 },
		];
		assert.deepEqual(boxOf(points), { west: 2.3, south: 48.82, east: 2.4, north: 48.9 });
		assert.deepEqual(boxOf(points.toReversed()), { west: 2.3, south: 48.82, east: 2.4, north: 48.9 });
	});

	it("has no size around a single point", () =>
	{
		assert.deepEqual(boxOf([{ lat: 48.86, lon: 2.35 }]), { west: 2.35, south: 48.86, east: 2.35, north: 48.86 });
	});
});
