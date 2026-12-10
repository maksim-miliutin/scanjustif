import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { PMTiles, type RangeResponse, type Source, TileType, zxyToTileId } from "pmtiles";

import { PARIS_BOX } from "../../src/domain/care/area.ts";
import { ZONE_BOXES } from "../../src/domain/care/region.ts";
import { fictitiousArchive, LABEL_NAME, MAX_ZOOM, MIN_ZOOM } from "../support/tiles.ts";

/** An archive read from memory, as the library reads one from a file or an address. */
function openArchive(bytes: Uint8Array)
{
	const source: Source = {
		getKey: () => "invented",
		getBytes: async (offset: number, length: number): Promise<RangeResponse> => ({ data: bytes.slice(offset, offset + length).buffer as ArrayBuffer }),
	};

	return new PMTiles(source);
}

/** The column and row of the tile of a point, at a zoom. */
function tileAt(zoom: number, lon: number, lat: number): [number, number]
{
	const scale = 2 ** zoom;
	const y = ((1 - Math.log(Math.tan((lat * Math.PI) / 180) + 1 / Math.cos((lat * Math.PI) / 180)) / Math.PI) / 2) * scale;

	return [Math.floor(((lon + 180) / 360) * scale), Math.floor(y)];
}

const text = (data: ArrayBuffer) => new TextDecoder("utf-8").decode(data);

describe("the invented archive of tiles", () =>
{
	it("opens as an archive of vector tiles with the zooms and the box of the region", async () =>
	{
		const header = await openArchive(fictitiousArchive()).getHeader();
		const region = ZONE_BOXES["ile-de-france"];
		assert.equal(header.specVersion, 3);
		assert.equal(header.tileType, TileType.Mvt);
		assert.equal(header.minZoom, MIN_ZOOM);
		assert.equal(header.maxZoom, MAX_ZOOM);
		assert.ok(Math.abs(header.minLon - region.west) < 1e-6 && Math.abs(header.maxLat - region.north) < 1e-6);
	});

	it("holds the tile of the middle of Paris at every zoom, with earth, water and a road", async () =>
	{
		const archive = openArchive(fictitiousArchive());
		const lon = (PARIS_BOX.west + PARIS_BOX.east) / 2;
		const lat = (PARIS_BOX.south + PARIS_BOX.north) / 2;
		for (let zoom = MIN_ZOOM; zoom <= MAX_ZOOM; zoom++)
		{
			const [column, row] = tileAt(zoom, lon, lat);
			const tile = await archive.getZxy(zoom, column, row);
			assert.ok(tile !== undefined, `no tile at ${zoom}/${column}/${row}`);
			const words = text(tile.data);
			for (const layer of ["earth", "water", "roads", "places", "major_road", LABEL_NAME])
			{
				assert.ok(words.includes(layer), `${layer} is missing from ${zoom}/${column}/${row}`);
			}
		}
	});

	it("puts the label in one tile only, and leaves out a tile far from Paris", async () =>
	{
		const archive = openArchive(fictitiousArchive());
		const [first, top] = tileAt(11, PARIS_BOX.west - 0.05, PARIS_BOX.north + 0.05);
		const [last, bottom] = tileAt(11, PARIS_BOX.east + 0.05, PARIS_BOX.south - 0.05);
		let tiles = 0;
		const labelled: string[] = [];
		for (let column = first; column <= last; column++)
		{
			for (let row = top; row <= bottom; row++)
			{
				const tile = await archive.getZxy(11, column, row);
				tiles += tile === undefined ? 0 : 1;
				if (tile !== undefined && text(tile.data).includes(LABEL_NAME))
				{
					labelled.push(`${column}/${row}`);
				}
			}
		}
		assert.ok(tiles >= 4, `only ${tiles} tiles cover the box`);
		assert.equal(labelled.length, 1, `the label is in ${labelled.join(", ") || "no tile"}`);
		assert.equal(await archive.getZxy(11, 0, 0), undefined);
		assert.equal(zxyToTileId(0, 0, 0), 0);
	});

	it("is the same bytes each time", () =>
	{
		assert.deepEqual(fictitiousArchive(), fictitiousArchive());
	});
});
