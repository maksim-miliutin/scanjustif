import { gzipSync } from "node:zlib";

import { zxyToTileId } from "pmtiles";

import { PARIS_BOX } from "../../src/domain/care/area.ts";
import { ZONE_BOXES } from "../../src/domain/care/region.ts";

/** The name on the one label of the archive: it needs the three ranges of glyphs that the site serves (letters, the ligature, the apostrophe). */
export const LABEL_NAME = "Cœur d’essai";

/** Where the label stands: the middle of the box of Paris. */
const LABEL_AT = { lon: (PARIS_BOX.west + PARIS_BOX.east) / 2, lat: (PARIS_BOX.south + PARIS_BOX.north) / 2 };

export const MIN_ZOOM = 0;
export const MAX_ZOOM = 12;

const EXTENT = 4096;

/** The bytes of a number in the base 128 of protobuf. */
function varint(value: number): number[]
{
	const bytes: number[] = [];
	let rest = value;
	while (rest >= 0x80)
	{
		bytes.push((rest % 0x80) | 0x80);
		rest = Math.floor(rest / 0x80);
	}
	bytes.push(rest);

	return bytes;
}

const key = (field: number, wire: number) => varint(field * 8 + wire);
const bytesField = (field: number, bytes: readonly number[]) => [...key(field, 2), ...varint(bytes.length), ...bytes];
const textField = (field: number, text: string) => bytesField(field, [...new TextEncoder().encode(text)]);
const numberField = (field: number, value: number) => [...key(field, 0), ...varint(value)];
const zigzag = (value: number) => (value << 1) ^ (value >> 31);

type Value = string | number;
type Shape = { type: "point" | "line" | "polygon"; points: readonly (readonly [number, number])[] };
type Feature = { shape: Shape; tags: Record<string, Value> };

/** The commands of a geometry of a vector tile: move, line, close, each point after the first as a step from the one before. */
function commands({ type, points }: Shape): number[]
{
	const [first, ...others] = points;
	const out = [(1 & 7) | (1 << 3), zigzag(first![0]), zigzag(first![1])];
	if (type !== "point")
	{
		out.push((2 & 7) | (others.length << 3));
		let [x, y] = first!;
		for (const point of others)
		{
			out.push(zigzag(point[0] - x), zigzag(point[1] - y));
			[x, y] = point;
		}
	}
	if (type === "polygon")
	{
		out.push((7 & 7) | (1 << 3));
	}

	return out;
}

/** A layer of a vector tile, with its features and the values of their tags. */
function layer(name: string, features: readonly Feature[]): number[]
{
	const keys: string[] = [];
	const values: Value[] = [];
	const index = <T>(list: T[], item: T) => (list.includes(item) ? list.indexOf(item) : list.push(item) - 1);
	const body = [...numberField(15, 2), ...textField(1, name)];
	for (const { shape, tags } of features)
	{
		const pairs = Object.entries(tags).flatMap(([tag, value]) => [index(keys, tag), index(values, value)]);
		const kind = { point: 1, line: 2, polygon: 3 }[shape.type];
		body.push(...bytesField(2, [
			...bytesField(2, pairs.flatMap(varint)),
			...numberField(3, kind),
			...bytesField(4, commands(shape).flatMap(varint)),
		]));
	}
	for (const tag of keys)
	{
		body.push(...textField(3, tag));
	}
	for (const value of values)
	{
		body.push(...bytesField(4, typeof value === "string" ? textField(1, value) : numberField(5, value)));
	}
	body.push(...numberField(5, EXTENT));

	return body;
}

const FULL: Shape = { type: "polygon", points: [[0, 0], [EXTENT, 0], [EXTENT, EXTENT], [0, EXTENT]] };
const band = (from: number, to: number): Shape => ({ type: "polygon", points: [[0, from], [EXTENT, from], [EXTENT, to], [0, to]] });

/** The column and the row of the tile that holds a point, and where in it the point is. */
function tileOf(zoom: number, lon: number, lat: number)
{
	const scale = 2 ** zoom;
	const x = ((lon + 180) / 360) * scale;
	const y = ((1 - Math.log(Math.tan((lat * Math.PI) / 180) + 1 / Math.cos((lat * Math.PI) / 180)) / Math.PI) / 2) * scale;

	return { column: Math.floor(x), row: Math.floor(y), x: Math.round((x - Math.floor(x)) * EXTENT), y: Math.round((y - Math.floor(y)) * EXTENT) };
}

/**
 * One tile as the style of the map reads it: earth under everything, a band of water, a road
 * across, and in the tile of the middle one label. Invented, and the same everywhere.
 */
function tile(zoom: number, column: number, row: number): Uint8Array
{
	const middle = tileOf(zoom, LABEL_AT.lon, LABEL_AT.lat);
	const layers = [
		layer("earth", [{ shape: FULL, tags: {} }]),
		layer("water", [{ shape: band(3000, 3400), tags: { kind: "river" } }]),
		layer("roads", [{ shape: { type: "line", points: [[0, 1400], [EXTENT, 1400]] }, tags: { kind: "major_road", kind_detail: "secondary", min_zoom: 8 } }]),
	];
	if (middle.column === column && middle.row === row)
	{
		layers.push(layer("places", [{
			shape: { type: "point", points: [[middle.x, middle.y]] },
			tags: { kind: "locality", name: LABEL_NAME, min_zoom: 6, population_rank: 13 },
		}]));
	}

	return gzipSync(Uint8Array.from(layers.flatMap((one) => bytesField(3, one))));
}

/** The directory of an archive: one entry for each tile, in the order of their identifiers. */
function directory(entries: readonly { id: number; offset: number; length: number }[]): Uint8Array
{
	const bytes = [...varint(entries.length)];
	let last = 0;
	for (const { id } of entries)
	{
		bytes.push(...varint(id - last));
		last = id;
	}
	bytes.push(...entries.flatMap(() => varint(1)), ...entries.flatMap(({ length }) => varint(length)));
	entries.forEach(({ offset }, at) =>
	{
		const before = entries[at - 1];
		bytes.push(...varint(before !== undefined && offset === before.offset + before.length ? 0 : offset + 1));
	});

	return gzipSync(Uint8Array.from(bytes));
}

/** The 127 bytes that open an archive of PMTiles 3, and tell where each part of it lies. */
function header(parts: { root: number; metadata: number; data: number; tiles: number; rootAt: number; metadataAt: number; dataAt: number }): Uint8Array
{
	const bytes = new Uint8Array(127);
	const view = new DataView(bytes.buffer);
	bytes.set(new TextEncoder().encode("PMTiles"));
	view.setUint8(7, 3);
	view.setBigUint64(8, BigInt(parts.rootAt), true);
	view.setBigUint64(16, BigInt(parts.root), true);
	view.setBigUint64(24, BigInt(parts.metadataAt), true);
	view.setBigUint64(32, BigInt(parts.metadata), true);
	view.setBigUint64(40, BigInt(parts.dataAt), true);
	view.setBigUint64(48, 0n, true);
	view.setBigUint64(56, BigInt(parts.dataAt), true);
	view.setBigUint64(64, BigInt(parts.data), true);
	for (const at of [72, 80, 88])
	{
		view.setBigUint64(at, BigInt(parts.tiles), true);
	}
	// Clustered, the directories and the tiles packed with gzip, and the tiles are vectors.
	view.setUint8(96, 1);
	view.setUint8(97, 2);
	view.setUint8(98, 2);
	view.setUint8(99, 1);
	view.setUint8(100, MIN_ZOOM);
	view.setUint8(101, MAX_ZOOM);
	// The header says it holds the region, as the published one does; its few tiles stay around Paris.
	const region = ZONE_BOXES["ile-de-france"];
	for (const [at, degrees] of [[102, region.west], [106, region.south], [110, region.east], [114, region.north]] as const)
	{
		view.setInt32(at, Math.round(degrees * 1e7), true);
	}
	view.setUint8(118, 10);
	view.setInt32(119, Math.round(LABEL_AT.lon * 1e7), true);
	view.setInt32(123, Math.round(LABEL_AT.lat * 1e7), true);

	return bytes;
}

/**
 * A whole archive of tiles, in the format PMTiles 3, of an invented city: every tile of the
 * box of Paris and a little round it, from the world down to MAX_ZOOM. `metadata` is what
 * the archive says of itself, as the build of a basemap would.
 */
export function fictitiousArchive(metadata: Record<string, unknown> = { name: "Invented city", attribution: "Invented" }): Uint8Array
{
	const tiles: { id: number; bytes: Uint8Array }[] = [];
	for (let zoom = MIN_ZOOM; zoom <= MAX_ZOOM; zoom++)
	{
		const from = tileOf(zoom, PARIS_BOX.west - 0.05, PARIS_BOX.north + 0.05);
		const to = tileOf(zoom, PARIS_BOX.east + 0.05, PARIS_BOX.south - 0.05);
		for (let column = from.column; column <= to.column; column++)
		{
			for (let row = from.row; row <= to.row; row++)
			{
				tiles.push({ id: zxyToTileId(zoom, column, row), bytes: tile(zoom, column, row) });
			}
		}
	}
	tiles.sort((first, second) => first.id - second.id);
	let offset = 0;
	const entries = tiles.map(({ id, bytes }) =>
	{
		const entry = { id, offset, length: bytes.length };
		offset += bytes.length;

		return entry;
	});
	const root = directory(entries);
	const described = gzipSync(JSON.stringify(metadata));
	const rootAt = 127;
	const metadataAt = rootAt + root.length;
	const dataAt = metadataAt + described.length;
	const archive = new Uint8Array(dataAt + offset);
	archive.set(header({ root: root.length, metadata: described.length, data: offset, tiles: tiles.length, rootAt, metadataAt, dataAt }));
	archive.set(root, rootAt);
	archive.set(described, metadataAt);
	let at = dataAt;
	for (const { bytes } of tiles)
	{
		archive.set(bytes, at);
		at += bytes.length;
	}

	return archive;
}
