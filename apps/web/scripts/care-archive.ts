import { type FileHandle, open, stat } from "node:fs/promises";

import { PMTiles, type RangeResponse, type Source, TileType } from "pmtiles";

import { type Box, PARIS_BOX } from "../src/domain/care/area.ts";
import { MAP_MIN_ZOOM, ZONE_BOXES } from "../src/domain/care/region.ts";

/**
 * The most the archive of the region may weigh. GitHub Pages takes sites up to 1 GB, and
 * Cloudflare keeps in its cache files up to 512 MB; the map reads a few kilobytes of it at a time.
 */
export const MAX_ARCHIVE_BYTES = 500_000_000;


/** The tile of the middle of Paris is read at the highest zoom the archive has, up to this one: at 15 it holds little, and may hold no road. */
const INSPECTED_ZOOM = 14;

/** The zoom at which the tile of the middle of Paris is read, for an archive that stops at `maxZoom`. */
export function inspectedZoomOf(maxZoom: number): number
{
	return Math.min(maxZoom, INSPECTED_ZOOM);
}

/** What the archive says of itself, and of the tile in the middle of Paris. */
export type ArchiveInfo = {
	bytes: number;
	vector: boolean;
	minZoom: number;
	maxZoom: number;
	bounds: Box;
	tiles: number;
	/** The layers the metadata lists, empty when it lists none. */
	listedLayers: string[];
	/** The layers of the tile of the middle of Paris at the zoom `inspectedZoom`; empty when there is no such tile. */
	tileLayers: string[];
	inspectedZoom: number;
	/** The name, version and date of the data the build wrote in its metadata, when it did. */
	built: { name?: string; version?: string; osmTime?: string };
};

function fileSource(path: string, handle: FileHandle): Source
{
	return {
		getKey: () => path,
		getBytes: async (offset: number, length: number): Promise<RangeResponse> =>
		{
			const buffer = new Uint8Array(length);
			const { bytesRead } = await handle.read(buffer, 0, length, offset);

			return { data: buffer.buffer.slice(0, bytesRead) as ArrayBuffer };
		},
	};
}

/** The tile of a point at a zoom, as column and row. */
export function tileOf(zoom: number, lon: number, lat: number): [number, number]
{
	const scale = 2 ** zoom;
	const y = ((1 - Math.log(Math.tan((lat * Math.PI) / 180) + 1 / Math.cos((lat * Math.PI) / 180)) / Math.PI) / 2) * scale;

	return [Math.floor(((lon + 180) / 360) * scale), Math.floor(y)];
}

/** Calls `visit` for each field of a protobuf message, with its number and, for text and messages, its bytes. */
function eachField(message: Uint8Array, visit: (field: number, bytes: Uint8Array | null) => void): void
{
	let at = 0;
	const varint = (): number =>
	{
		let value = 0;
		for (let shift = 0; ; shift += 7)
		{
			const byte = message[at++];
			if (byte === undefined)
			{
				throw new Error("The tile ends inside a number");
			}

			value += (byte & 0x7f) * 2 ** shift;
			if (byte < 0x80)
			{
				return value;
			}
		}
	};

	while (at < message.length)
	{
		const key = varint();
		const wire = key % 8;
		let bytes: Uint8Array | null = null;
		if (wire === 0)
		{
			varint();
		}
		else if (wire === 1 || wire === 5)
		{
			at += wire === 1 ? 8 : 4;
		}
		else if (wire === 2)
		{
			const length = varint();
			bytes = message.subarray(at, at + length);
			if (bytes.length !== length)
			{
				throw new Error("The tile ends inside a field");
			}
			at += length;
		}
		else
		{
			throw new Error(`The tile has a field of an unknown kind (${wire})`);
		}

		visit(Math.floor(key / 8), bytes);
	}
}

/** The names of the layers of a vector tile: field 1 of each message of field 3, read off the protobuf. */
export function layersOf(tile: Uint8Array): string[]
{
	const names: string[] = [];
	eachField(tile, (field, layer) =>
	{
		if (field === 3 && layer !== null)
		{
			eachField(layer, (inner, name) =>
			{
				if (inner === 1 && name !== null)
				{
					names.push(new TextDecoder("utf-8").decode(name));
				}
			});
		}
	});

	return names;
}

function text(value: unknown): string | undefined
{
	return typeof value === "string" && value !== "" ? value : undefined;
}

/** Reads the header, the metadata and the tile of the middle of Paris of an archive, with the range reads of the library of the site. */
export async function describeArchive(path: string): Promise<ArchiveInfo>
{
	const { size } = await stat(path);
	const handle = await open(path, "r");
	try
	{
		const archive = new PMTiles(fileSource(path, handle));
		const header = await archive.getHeader();
		const metadata = (await archive.getMetadata()) as Record<string, unknown>;

		const layers = metadata["vector_layers"];
		const listedLayers = Array.isArray(layers)
			? layers.flatMap((each) => (typeof each === "object" && each !== null && typeof (each as { id?: unknown }).id === "string" ? [(each as { id: string }).id] : []))
			: [];

		const inspectedZoom = inspectedZoomOf(header.maxZoom);
		const [column, row] = tileOf(inspectedZoom, (PARIS_BOX.west + PARIS_BOX.east) / 2, (PARIS_BOX.south + PARIS_BOX.north) / 2);
		const tile = await archive.getZxy(inspectedZoom, column, row);

		return {
			bytes: size,
			vector: header.tileType === TileType.Mvt,
			minZoom: header.minZoom,
			maxZoom: header.maxZoom,
			bounds: { west: header.minLon, south: header.minLat, east: header.maxLon, north: header.maxLat },
			tiles: header.numAddressedTiles,
			listedLayers,
			tileLayers: tile === undefined ? [] : layersOf(new Uint8Array(tile.data)),
			inspectedZoom,
			built: { name: text(metadata["name"]), version: text(metadata["version"]), osmTime: text(metadata["planetiler:osm:osmosisreplicationtime"]) },
		};
	}
	finally
	{
		await handle.close();
	}
}

/** What the archive must be for the map: the last zoom the publication asked for, and the layers every tile of the city holds. */
export type ArchiveRules = {
	maxZoom: number;
	/** Layers the tile of the middle of Paris must have. */
	tileLayers: readonly string[];
	/** Layers the style draws: one missing from the metadata is told, not refused. */
	styleLayers: readonly string[];
};

/** The tolerance on the box, in degrees: the cut is made on tiles, so the box can only be wider. */
const BOX_MARGIN = 0.005;

/** What is wrong with the archive, and what is only worth knowing. Empty `problems` means it can be published. */
export function checkArchive(info: ArchiveInfo, rules: ArchiveRules): { problems: string[]; notes: string[] }
{
	const problems: string[] = [];
	const notes: string[] = [];
	if (!info.vector)
	{
		problems.push("the tiles are not vector tiles");
	}
	if (info.bytes <= 0 || info.tiles <= 0)
	{
		problems.push("the archive is empty");
	}
	if (info.bytes > MAX_ARCHIVE_BYTES)
	{
		problems.push(`the archive weighs ${Math.round(info.bytes / 1e6)} MB, over the ${MAX_ARCHIVE_BYTES / 1e6} MB allowed: ask for a lower maximum zoom`);
	}
	if (info.minZoom > MAP_MIN_ZOOM)
	{
		problems.push(`it starts at zoom ${info.minZoom}, the map starts at ${MAP_MIN_ZOOM}`);
	}
	if (info.maxZoom < rules.maxZoom)
	{
		problems.push(`it stops at zoom ${info.maxZoom}, ${rules.maxZoom} was asked`);
	}

	const { bounds } = info;
	const region = ZONE_BOXES["ile-de-france"];
	if (bounds.west > region.west + BOX_MARGIN || bounds.south > region.south + BOX_MARGIN || bounds.east < region.east - BOX_MARGIN || bounds.north < region.north - BOX_MARGIN)
	{
		problems.push(`its box (${bounds.west}, ${bounds.south}, ${bounds.east}, ${bounds.north}) does not cover Île-de-France`);
	}

	if (info.tileLayers.length === 0)
	{
		problems.push(`there is no tile in the middle of Paris at zoom ${info.inspectedZoom}`);
	}
	else
	{
		const missing = rules.tileLayers.filter((name) => !info.tileLayers.includes(name));
		if (missing.length > 0)
		{
			problems.push(`the tile of the middle of Paris lacks the layers ${missing.join(", ")} (it has ${info.tileLayers.join(", ")})`);
		}
	}

	if (info.listedLayers.length === 0)
	{
		notes.push("the metadata lists no layers: the style could not be compared with them");
	}
	else
	{
		const absent = rules.styleLayers.filter((name) => !info.listedLayers.includes(name));
		if (absent.length > 0)
		{
			notes.push(`the style draws layers the archive does not list: ${absent.join(", ")}`);
		}
	}

	return { problems, notes };
}
