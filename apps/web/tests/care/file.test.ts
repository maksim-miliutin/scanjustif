import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { parseCareFile } from "../../src/domain/care/file.ts";
import { CARE_FILE } from "../support/care.ts";

/** The file as the page receives it: text, then JSON. */
function received(file: unknown): unknown
{
	return JSON.parse(JSON.stringify(file));
}

function withPoint(change: Record<string, unknown>, at = 1): unknown
{
	const file = received(CARE_FILE) as { points: Record<string, unknown>[] };
	file.points[at] = { ...file.points[at], ...change };

	return file;
}

describe("care points file", () =>
{
	it("reads the file the publication writes", () =>
	{
		assert.deepEqual(parseCareFile(received(CARE_FILE)), CARE_FILE);
	});

	it("reads a file without any point", () =>
	{
		assert.deepEqual(parseCareFile({ sources: CARE_FILE.sources, places: {}, points: [] }), { sources: CARE_FILE.sources, places: {}, points: [] });
	});

	it("reads the places of the points: their name, their department, and whether they are in the Grand Paris", () =>
	{
		assert.deepEqual(parseCareFile(received(CARE_FILE)).places, CARE_FILE.places);
	});

	it("refuses a place that is not a district of Paris or a commune of a department of the region", () =>
	{
		const withPlace = (code: string, place: unknown) => ({ ...(received(CARE_FILE) as object), places: { ...CARE_FILE.places, [code]: place } });
		const good = { name: "Meaux", department: "77", grandParis: false };
		assert.equal(parseCareFile(withPlace("77284", good)).places["77284"]?.name, "Meaux");
		for (const [code, place] of [
			["77284", { ...good, name: " " }],
			["77284", { ...good, department: "78" }],
			["77284", { ...good, grandParis: "non" }],
			["69123", { ...good, department: "69" }],
			["7728", { ...good }],
			["77284", "Meaux"],
		] as const)
		{
			assert.throws(() => parseCareFile(withPlace(code, place)), /place/i, `${code} ${JSON.stringify(place)}`);
		}
		assert.throws(() => parseCareFile({ sources: CARE_FILE.sources, points: [] }), /places/i);
	});

	it("keeps of a place only what the page shows", () =>
	{
		const file = received(CARE_FILE) as { places: Record<string, Record<string, unknown>> };
		file.places["75101"] = { ...file.places["75101"], mayor: "FICTIVENOM" };
		assert.doesNotMatch(JSON.stringify(parseCareFile(file)), /FICTIVENOM/);
	});

	it("keeps only what the map shows, so that a name sent by mistake is dropped", () =>
	{
		const read = parseCareFile(withPoint({ name: "DOCTEUR FICTIVENOM", person: "10000000001", phone: "0100000000" }));

		assert.doesNotMatch(JSON.stringify(read), /FICTIVENOM|10000000001|0100000000/);
		assert.deepEqual(read.points[1], CARE_FILE.points[1]);
	});

	it("refuses what is not an object, and a file without its sources or its points", () =>
	{
		for (const bad of [null, "text", 3, [], {}, { points: [] }, { sources: CARE_FILE.sources }, { sources: CARE_FILE.sources, places: {}, points: {} }])
		{
			assert.throws(() => parseCareFile(bad), /care points file/i, JSON.stringify(bad));
		}
	});

	it("refuses dates that are not dates", () =>
	{
		for (const sources of [{ finess: "2026-12", rpps: "hier" }, { finess: 202612, rpps: "2026-12-05" }, { rpps: "2026-12-05" }])
		{
			assert.throws(() => parseCareFile({ sources, places: {}, points: [] }), /sources/i);
		}
	});

	it("reads a clinic as a site, and refuses one without its name or category", () =>
	{
		const clinic = CARE_FILE.points.findIndex((point) => point.kind === "clinic");
		assert.ok(clinic >= 0);
		assert.deepEqual(parseCareFile(received(CARE_FILE)).points[clinic], CARE_FILE.points[clinic]);
		assert.throws(() => parseCareFile(withPoint({ name: undefined }, clinic)), new RegExp(`point ${clinic}`));
		assert.throws(() => parseCareFile(withPoint({ category: " " }, clinic)), new RegExp(`point ${clinic}`));
	});

	it("names the point it cannot read", () =>
	{
		assert.throws(() => parseCareFile(withPoint({ kind: "pharmacy" }, 3)), /point 3/);
		assert.throws(() => parseCareFile(withPoint({ place: "75121" }, 2)), /point 2/);
	});

	it("refuses a point whose place is not among the places of the file", () =>
	{
		for (const place of ["77284", "", 75101, null, undefined])
		{
			assert.throws(() => parseCareFile(withPoint({ place })), /point 1/, String(place));
		}
	});

	it("refuses a count of practitioners that is not a whole number of one or more", () =>
	{
		for (const count of [0, -1, 1.5, "2", null])
		{
			assert.throws(() => parseCareFile(withPoint({ count })), /point 1/, String(count));
		}
	});

	it("refuses a point without an address, or without a place", () =>
	{
		for (const change of [{ address: "" }, { address: 5 }, { lat: null }, { lon: "2.3" }, { lat: Number.NaN }])
		{
			assert.throws(() => parseCareFile(withPoint(change)), /point 1/, JSON.stringify(change));
		}
	});

	it("refuses a site without its name or its category", () =>
	{
		for (const change of [{ name: "" }, { name: undefined }, { category: undefined }])
		{
			assert.throws(() => parseCareFile(withPoint(change, 0)), /point 0/, JSON.stringify(change));
		}
	});
});
