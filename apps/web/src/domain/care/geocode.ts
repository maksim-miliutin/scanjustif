import { plainForm } from "../documents/text.ts";
import { MIN_ADDRESS_SCORE } from "./address.ts";
import { readCsv, writeCsv } from "./csv.ts";
import type { Position } from "./types.ts";

/**
 * Talks to the batch address geocoder of the Géoplateforme (IGN), which places each line
 * of a CSV on the national address base (BAN):
 * POST https://data.geopf.fr/geocodage/search/csv with columns=street, postcode=postcode,
 * citycode=citycode. The answer repeats each line and adds the result_* columns.
 * https://geoservices.ign.fr/documentation/services/services-geoplateforme/geocodage
 */

/** An address as both directories write it. */
export type Address = {
	street: string;
	postcode: string;
	citycode: string;
};

/** Where the address base puts an address, and the name it gives it. */
export type Place = {
	/** BAN identifier of the number: two practices with the same one stand at the same door. */
	id: string;
	label: string;
	position: Position;
};

/** One key per address, whatever the case, accents and spaces of the directory it comes from. */
export function addressKey(street: string, citycode: string): string
{
	return `${citycode.trim()} ${plainForm(street)}`;
}

const REQUEST_HEADER = ["key", "street", "postcode", "citycode"];

/** The CSV to send, each address once. */
export function geocodingRequest(addresses: readonly Address[]): string
{
	const rows = new Map<string, string[]>();
	for (const address of addresses)
	{
		const key = addressKey(address.street, address.citycode);
		if (!rows.has(key))
		{
			rows.set(key, [key, address.street, address.postcode, address.citycode]);
		}
	}

	return writeCsv([REQUEST_HEADER, ...rows.values()]);
}

const ANSWER_COLUMNS = [
	"key", "citycode", "latitude", "longitude",
	"result_label", "result_score", "result_type", "result_id", "result_citycode",
] as const;

type Column = (typeof ANSWER_COLUMNS)[number];

function numberOf(value: string): number
{
	return value.trim() === "" ? NaN : Number(value);
}

/**
 * The addresses the geocoder found at their very number, with a score of at least 0.8
 * and in the district or commune they were sent with, by key. The others stay unplaced: a
 * point at the middle of a street or in the next commune would send a patient to the wrong door.
 */
export function readGeocoded(csv: string): Map<string, Place>
{
	const [header = [], ...lines] = readCsv(csv);
	const missing = ANSWER_COLUMNS.filter((name) => !header.includes(name));
	if (missing.length > 0)
	{
		throw new Error(`Geocoder answer lacks ${missing.join(", ")}`);
	}

	const at = (name: Column) => header.indexOf(name);
	const places = new Map<string, Place>();
	lines.forEach((cells, index) =>
	{
		if (cells.length !== header.length)
		{
			throw new Error(`Geocoder line ${index + 2} has ${cells.length} cells, the header has ${header.length}`);
		}

		const cell = (name: Column) => (cells[at(name)] ?? "").trim();
		const lat = numberOf(cell("latitude"));
		const lon = numberOf(cell("longitude"));
		const found = cell("result_type") === "housenumber"
			&& numberOf(cell("result_score")) >= MIN_ADDRESS_SCORE
			&& cell("result_citycode") === cell("citycode")
			&& Number.isFinite(lat)
			&& Number.isFinite(lon);
		if (found)
		{
			places.set(cell("key"), { id: cell("result_id"), label: cell("result_label"), position: { lat, lon } });
		}
	});

	return places;
}
