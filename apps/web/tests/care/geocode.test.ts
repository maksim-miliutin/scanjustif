import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { readCsv, writeCsv } from "../../src/domain/care/csv.ts";
import { addressKey, geocodingRequest, readGeocoded } from "../../src/domain/care/geocode.ts";

// The columns the geocoder adds to each line it was sent, after the line itself.
const ANSWER_HEADER = [
	"key", "street", "postcode", "citycode",
	"latitude", "longitude", "result_label", "result_score", "result_score_next", "result_type", "result_id",
	"result_housenumber", "result_name", "result_street", "result_postcode", "result_city", "result_context",
	"result_citycode", "result_oldcitycode", "result_oldcity", "result_district", "result_status",
];

// A fictitious address, found at its number.
const FOUND: Record<string, string> = {
	key: "75120 39 AVENUE FICTIVE",
	street: "39 Avenue FICTIVE",
	postcode: "75020",
	citycode: "75120",
	latitude: "48.865001",
	longitude: "2.398002",
	result_label: "39 Avenue Fictive 75020 Paris",
	result_score: "0.96",
	result_type: "housenumber",
	result_id: "75120_0001_00039",
	result_citycode: "75120",
	result_status: "ok",
};

function answer(...rows: Record<string, string>[]): string
{
	return writeCsv([ANSWER_HEADER, ...rows.map((row) => ANSWER_HEADER.map((name) => row[name] ?? ""))]);
}

describe("address key", () =>
{
	it("is the same whatever the case, the accents and the spaces", () =>
	{
		assert.equal(addressKey("12  rue de l'Église", "75104"), addressKey("12 RUE DE L'EGLISE ", "75104"));
	});

	it("tells the same street in two districts apart", () =>
	{
		assert.notEqual(addressKey("1 Rue FICTIVE", "75104"), addressKey("1 Rue FICTIVE", "75105"));
	});
});

describe("geocoding request", () =>
{
	it("sends each address once, with its postcode and district", () =>
	{
		const sent = readCsv(geocodingRequest([
			{ street: "39 Avenue FICTIVE", postcode: "75020", citycode: "75120" },
			{ street: "39  avenue fictive", postcode: "75020", citycode: "75120" },
			{ street: "1, Place FICTIVE", postcode: "75011", citycode: "75111" },
		]));

		assert.deepEqual(sent, [
			["key", "street", "postcode", "citycode"],
			[addressKey("39 Avenue FICTIVE", "75120"), "39 Avenue FICTIVE", "75020", "75120"],
			[addressKey("1, Place FICTIVE", "75111"), "1, Place FICTIVE", "75011", "75111"],
		]);
	});
});

describe("geocoder answer", () =>
{
	it("places an address found at its number", () =>
	{
		const places = readGeocoded(answer(FOUND));

		assert.deepEqual(places.get(FOUND.key!), {
			id: "75120_0001_00039",
			label: "39 Avenue Fictive 75020 Paris",
			position: { lat: 48.865001, lon: 2.398002 },
		});
	});

	it("takes a score of 0.8 and leaves 0.79", () =>
	{
		assert.equal(readGeocoded(answer({ ...FOUND, result_score: "0.8" })).size, 1);
		assert.equal(readGeocoded(answer({ ...FOUND, result_score: "0.79" })).size, 0);
	});

	it("leaves an address found only at its street, its town or not at all", () =>
	{
		for (const type of ["street", "locality", "municipality", ""])
		{
			assert.equal(readGeocoded(answer({ ...FOUND, result_type: type })).size, 0, type);
		}
	});

	it("leaves an address the geocoder moved to another district", () =>
	{
		assert.equal(readGeocoded(answer({ ...FOUND, result_citycode: "75119" })).size, 0);
	});

	it("leaves a line without usable coordinates", () =>
	{
		assert.equal(readGeocoded(answer({ ...FOUND, latitude: "" })).size, 0);
		assert.equal(readGeocoded(answer({ ...FOUND, longitude: "est" })).size, 0);
	});

	it("names the column it misses", () =>
	{
		const header = ANSWER_HEADER.filter((name) => name !== "result_citycode");
		const text = writeCsv([header, header.map((name) => FOUND[name] ?? "")]);

		assert.throws(() => readGeocoded(text), /result_citycode/);
	});

	it("stops on a line shorter than the header", () =>
	{
		const text = answer(FOUND) + "75120 1 RUE FICTIVE,1 Rue FICTIVE\n";

		assert.throws(() => readGeocoded(text), /cells/);
	});
});
