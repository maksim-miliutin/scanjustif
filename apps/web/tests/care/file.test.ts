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
		assert.deepEqual(parseCareFile({ sources: CARE_FILE.sources, points: [] }), { sources: CARE_FILE.sources, points: [] });
	});

	it("keeps only what the map shows, so that a name sent by mistake is dropped", () =>
	{
		const read = parseCareFile(withPoint({ name: "DOCTEUR FICTIVENOM", person: "10000000001", phone: "0100000000" }));

		assert.doesNotMatch(JSON.stringify(read), /FICTIVENOM|10000000001|0100000000/);
		assert.deepEqual(read.points[1], CARE_FILE.points[1]);
	});

	it("refuses what is not an object, and a file without its sources or its points", () =>
	{
		for (const bad of [null, "text", 3, [], {}, { points: [] }, { sources: CARE_FILE.sources }, { sources: CARE_FILE.sources, points: {} }])
		{
			assert.throws(() => parseCareFile(bad), /care points file/i, JSON.stringify(bad));
		}
	});

	it("refuses dates that are not dates", () =>
	{
		for (const sources of [{ finess: "2026-12", rpps: "hier" }, { finess: 202612, rpps: "2026-12-05" }, { rpps: "2026-12-05" }])
		{
			assert.throws(() => parseCareFile({ sources, points: [] }), /sources/i);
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
		assert.throws(() => parseCareFile(withPoint({ district: 21 }, 2)), /point 2/);
	});

	it("refuses a district that is not one of the twenty", () =>
	{
		for (const district of [0, 21, 1.5, "11", null])
		{
			assert.throws(() => parseCareFile(withPoint({ district })), /point 1/, String(district));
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
