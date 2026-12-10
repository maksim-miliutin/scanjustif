import assert from "node:assert/strict";
import { mkdtempSync, rmSync, truncateSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, describe, it } from "node:test";

import { type ArchiveInfo, type ArchiveRules, checkArchive, describeArchive, inspectedZoomOf, layersOf, MAX_ARCHIVE_BYTES, tileOf } from "../../scripts/care-archive.ts";
import { ZONE_BOXES } from "../../src/domain/care/region.ts";

const REGION = ZONE_BOXES["ile-de-france"];
import { fictitiousArchive, MAX_ZOOM, MIN_ZOOM } from "../support/tiles.ts";

const root = mkdtempSync(join(tmpdir(), "care-archive-"));
after(() => rmSync(root, { recursive: true, force: true }));

let counter = 0;

function file(bytes: Uint8Array | string): string
{
	const path = join(root, `file-${++counter}`);
	writeFileSync(path, bytes);

	return path;
}

const RULES: ArchiveRules = { maxZoom: MAX_ZOOM, tileLayers: ["earth", "roads"], styleLayers: ["earth", "water", "roads", "places"] };

describe("describeArchive", () =>
{
	it("reads the header of the archive of the invented city", async () =>
	{
		const info = await describeArchive(file(fictitiousArchive()));
		assert.equal(info.vector, true);
		assert.equal(info.minZoom, MIN_ZOOM);
		assert.equal(info.maxZoom, MAX_ZOOM);
		assert.ok(info.tiles > 20);
		assert.ok(info.bytes > 1000);
		assert.ok(Math.abs(info.bounds.west - REGION.west) < 1e-6 && Math.abs(info.bounds.north - REGION.north) < 1e-6);
	});

	it("reads the layers of the tile of the middle of Paris, at the highest zoom up to 14", async () =>
	{
		const info = await describeArchive(file(fictitiousArchive()));
		assert.equal(info.inspectedZoom, MAX_ZOOM);
		assert.deepEqual([...info.tileLayers].sort(), ["earth", "places", "roads", "water"]);
	});

	it("reads what the build says of itself, and the layers it lists", async () =>
	{
		const info = await describeArchive(file(fictitiousArchive({
			name: "Protomaps Basemap",
			version: "4.15.2",
			"planetiler:osm:osmosisreplicationtime": "2026-12-06T05:00:00Z",
			vector_layers: [{ id: "earth" }, { id: "roads" }, { id: "water" }, { id: "places" }, { description: "no id" }],
		})));
		assert.deepEqual(info.built, { name: "Protomaps Basemap", version: "4.15.2", osmTime: "2026-12-06T05:00:00Z" });
		assert.deepEqual(info.listedLayers, ["earth", "roads", "water", "places"]);
	});

	it("tells nothing of a build that tells nothing", async () =>
	{
		const info = await describeArchive(file(fictitiousArchive({})));
		assert.deepEqual(info.built, { name: undefined, version: undefined, osmTime: undefined });
		assert.deepEqual(info.listedLayers, []);
	});

	it("refuses a file that is not an archive, a page of an error and a file cut short", async () =>
	{
		await assert.rejects(describeArchive(file("<html><body>Not found</body></html>".repeat(10))), /magic|PMTiles/i);
		await assert.rejects(describeArchive(file(new Uint8Array(0))), Error);
		await assert.rejects(describeArchive(join(root, "nothing-here")), /ENOENT/);
		await assert.rejects(describeArchive(file(fictitiousArchive().slice(0, 300))), Error);
	});
});

describe("layersOf", () =>
{
	it("lists the layers of a tile, in order", async () =>
	{
		const { PMTiles } = await import("pmtiles");
		const path = file(fictitiousArchive());
		const info = await describeArchive(path);
		assert.ok(info.tileLayers.length === 4 && PMTiles !== undefined);
		assert.deepEqual(info.tileLayers.slice(0, 3), ["earth", "water", "roads"]);
	});

	it("reads no layer from an empty tile, and stops on a tile that is cut", () =>
	{
		assert.deepEqual(layersOf(new Uint8Array(0)), []);
		// Field 3, a message of 5 bytes, with only 2 of them.
		assert.throws(() => layersOf(Uint8Array.from([0x1a, 0x05, 0x0a, 0x04])), /ends inside a field/);
		// A number that never ends.
		assert.throws(() => layersOf(Uint8Array.from([0x80])), /ends inside a number/);
		// A field of a kind protobuf does not have.
		assert.throws(() => layersOf(Uint8Array.from([0x0b])), /unknown kind/);
	});

	it("passes over the fields that are not layers", () =>
	{
		// Field 15 as a number (the version), then field 3 with a layer named "x".
		assert.deepEqual(layersOf(Uint8Array.from([0x78, 0x02, 0x1a, 0x03, 0x0a, 0x01, 0x78])), ["x"]);
	});
});

describe("inspectedZoomOf", () =>
{
	it("reads the tile at the zoom the archive stops at, and at 14 for one that goes further", () =>
	{
		assert.deepEqual([12, 13, 14, 15].map(inspectedZoomOf), [12, 13, 14, 14]);
	});
});

describe("tileOf", () =>
{
	it("finds the tile of a point as the maps do", () =>
	{
		assert.deepEqual(tileOf(0, 2.35, 48.85), [0, 0]);
		assert.deepEqual(tileOf(14, 2.3522, 48.8566), [8299, 5636]);
		assert.deepEqual(tileOf(12, 2.34375, 48.85625), [2074, 1409]);
	});
});

async function invented(): Promise<ArchiveInfo>
{
	return describeArchive(file(fictitiousArchive({ vector_layers: [{ id: "earth" }, { id: "water" }, { id: "roads" }, { id: "places" }] })));
}

describe("checkArchive", () =>
{
	it("accepts the archive of the invented city, and has nothing to add", async () =>
	{
		assert.deepEqual(checkArchive(await invented(), RULES), { problems: [], notes: [] });
	});

	it("notes the layers that the style draws and the archive does not list, and a metadata that lists none", async () =>
	{
		const info = await invented();
		assert.deepEqual(checkArchive(info, { ...RULES, styleLayers: ["earth", "buildings", "transit"] }).notes, ["the style draws layers the archive does not list: buildings, transit"]);
		assert.deepEqual(checkArchive({ ...info, listedLayers: [] }, RULES).notes, ["the metadata lists no layers: the style could not be compared with them"]);
		assert.deepEqual(checkArchive({ ...info, listedLayers: [] }, RULES).problems, []);
	});

	it("refuses an archive that is not made of vector tiles, or is empty", async () =>
	{
		const info = await invented();
		assert.deepEqual(checkArchive({ ...info, vector: false }, RULES).problems, ["the tiles are not vector tiles"]);
		assert.ok(checkArchive({ ...info, tiles: 0 }, RULES).problems.includes("the archive is empty"));
	});

	it("refuses an archive that is too heavy, and tells what to ask for", async () =>
	{
		const info = await invented();
		assert.deepEqual(checkArchive({ ...info, bytes: MAX_ARCHIVE_BYTES }, RULES).problems, []);
		const [problem, ...others] = checkArchive({ ...info, bytes: MAX_ARCHIVE_BYTES + 1 }, RULES).problems;
		assert.match(problem!, /weighs 500 MB, over the 500 MB allowed: ask for a lower maximum zoom/);
		assert.deepEqual(others, []);
	});

	it("refuses an archive that starts above the zoom of the map, or stops below the zoom asked", async () =>
	{
		const info = await invented();
		assert.deepEqual(checkArchive({ ...info, minZoom: 8 }, RULES).problems, []);
		assert.deepEqual(checkArchive({ ...info, minZoom: 9 }, RULES).problems, ["it starts at zoom 9, the map starts at 8"]);
		assert.deepEqual(checkArchive(info, { ...RULES, maxZoom: MAX_ZOOM + 1 }).problems, [`it stops at zoom ${MAX_ZOOM}, ${MAX_ZOOM + 1} was asked`]);
	});

	it("refuses an archive whose box leaves a side of the region out, and allows a little less than the box", async () =>
	{
		const info = await invented();
		const wide = { ...info.bounds, west: info.bounds.west + 0.004 };
		assert.deepEqual(checkArchive({ ...info, bounds: wide }, RULES).problems, []);
		for (const side of ["west", "south"] as const)
		{
			assert.match(checkArchive({ ...info, bounds: { ...info.bounds, [side]: info.bounds[side] + 0.01 } }, RULES).problems[0]!, /does not cover Île-de-France/, side);
		}
		for (const side of ["east", "north"] as const)
		{
			assert.match(checkArchive({ ...info, bounds: { ...info.bounds, [side]: info.bounds[side] - 0.01 } }, RULES).problems[0]!, /does not cover Île-de-France/, side);
		}
	});

	it("refuses an archive with no tile in the middle of Paris, or without the ground or the streets", async () =>
	{
		const info = await invented();
		assert.deepEqual(checkArchive({ ...info, tileLayers: [] }, RULES).problems, [`there is no tile in the middle of Paris at zoom ${MAX_ZOOM}`]);
		assert.deepEqual(checkArchive({ ...info, tileLayers: ["earth", "water"] }, RULES).problems, ["the tile of the middle of Paris lacks the layers roads (it has earth, water)"]);
		assert.deepEqual(checkArchive({ ...info, tileLayers: ["transportation"] }, RULES).problems, ["the tile of the middle of Paris lacks the layers earth, roads (it has transportation)"]);
	});

	it("tells every problem at once", async () =>
	{
		const info = await invented();
		const bad = checkArchive({ ...info, vector: false, minZoom: 12, tileLayers: [] }, RULES).problems;
		assert.equal(bad.length, 3);
	});
});

describe("a heavy archive", () =>
{
	it("is read by ranges, so its weight costs nothing", async () =>
	{
		const bytes = fictitiousArchive();
		const path = file(bytes);
		truncateSync(path, bytes.length + 600_000_000);
		const info = await describeArchive(path);
		assert.ok(info.bytes > MAX_ARCHIVE_BYTES);
		assert.match(checkArchive(info, RULES).problems[0]!, /allowed/);
	});
});
