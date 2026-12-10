import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { addressKey, type Place } from "../../src/domain/care/geocode.ts";
import { gatherPoints, placesOf, type CarePoint } from "../../src/domain/care/points.ts";
import type { Facility, Practice } from "../../src/domain/care/types.ts";

// Fictitious people, addresses and sites.
function practice(person: string, profession: Practice["profession"], street = "39 Avenue FICTIVE"): Practice
{
	return { person, profession, street, postcode: "75020", citycode: "75120" };
}

const DOOR_39: Place = {
	id: "75120_0001_00039",
	label: "39 Avenue Fictive 75020 Paris",
	position: { lat: 48.8650014, lon: 2.3980026 },
};

const CENTRE: Facility = {
	finess: "750000001",
	name: "CENTRE DE SANTE FICTIF",
	category: "124",
	kind: "health-centre",
	sector: "non-profit",
	street: "12 bis RUE FICTIVE",
	postcode: "75015",
	citycode: "75115",
	position: { lat: 48.841234, lon: 2.301234 },
};

function places(...entries: [string, string, Place][]): Map<string, Place>
{
	return new Map(entries.map(([street, citycode, place]) => [addressKey(street, citycode), place]));
}

const AT_39 = places(["39 Avenue FICTIVE", "75120", DOOR_39]);

describe("specialists on the map", () =>
{
	it("counts two dentists at one door as one point of two, rounded to five decimals", () =>
	{
		const { points } = gatherPoints({
			practices: [practice("10000000001", "dentist"), practice("10000000002", "dentist")],
			facilities: [],
			places: AT_39,
		});

		assert.deepEqual(points, [{
			kind: "dentist",
			count: 2,
			address: "39 Avenue Fictive 75020 Paris",
			place: "75120",
			lat: 48.865,
			lon: 2.398,
		}]);
	});

	it("counts once a dentist with two activities at the same door", () =>
	{
		const { points } = gatherPoints({
			practices: [practice("10000000001", "dentist"), practice("10000000001", "dentist")],
			facilities: [],
			places: AT_39,
		});

		assert.equal((points[0] as { count: number }).count, 1);
	});

	it("keeps a dentist and an optician at one door apart", () =>
	{
		const { points } = gatherPoints({
			practices: [practice("10000000001", "dentist"), practice("10000000002", "optician")],
			facilities: [],
			places: AT_39,
		});

		assert.deepEqual(points.map((point) => point.kind), ["dentist", "optician"]);
	});

	it("joins two spellings the address base puts at the same door", () =>
	{
		const { points } = gatherPoints({
			practices: [practice("10000000001", "dentist"), practice("10000000002", "dentist", "39 AV FICTIVE")],
			facilities: [],
			places: places(["39 Avenue FICTIVE", "75120", DOOR_39], ["39 AV FICTIVE", "75120", DOOR_39]),
		});

		assert.equal(points.length, 1);
		assert.equal((points[0] as { count: number }).count, 2);
	});

	it("counts the activities left off the map, each person once per address", () =>
	{
		const { points, unplaced } = gatherPoints({
			practices: [
				practice("10000000001", "dentist", "1 Rue INCONNUE"),
				practice("10000000001", "dentist", "1 Rue INCONNUE"),
				practice("10000000002", "audiologist", "1 Rue INCONNUE"),
				practice("10000000003", "dentist"),
			],
			facilities: [],
			places: AT_39,
		});

		assert.equal(points.length, 1);
		assert.equal(unplaced.practices, 2);
	});

	it("never carries a practitioner's number", () =>
	{
		const result = gatherPoints({
			practices: [practice("10000000001", "dentist"), practice("10000000002", "dentist", "1 Rue INCONNUE")],
			facilities: [],
			places: AT_39,
		});

		assert.doesNotMatch(JSON.stringify(result), /1000000000/);
	});
});

describe("sites on the map", () =>
{
	it("shows a site where FINESS+ puts it, with its name, category and the address base label", () =>
	{
		const { points } = gatherPoints({
			practices: [],
			facilities: [CENTRE],
			places: places(["12 bis RUE FICTIVE", "75115", {
				id: "75115_0002_00012_bis",
				label: "12 bis Rue Fictive 75015 Paris",
				position: { lat: 48.9, lon: 2.4 },
			}]),
		});

		assert.deepEqual(points, [{
			kind: "health-centre",
			name: "CENTRE DE SANTE FICTIF",
			category: "Centre de santé, privé à but non lucratif",
			address: "12 bis Rue Fictive 75015 Paris",
			place: "75115",
			lat: 48.84123,
			lon: 2.30123,
		}]);
	});

	it("says who runs a site after its category, and nothing when it is not known", () =>
	{
		const category = (facility: Facility) => (gatherPoints({ practices: [], facilities: [facility], places: new Map() }).points[0] as { category: string }).category;

		assert.equal(category({ ...CENTRE, category: "355", kind: "hospital", sector: "public" }), "Centre hospitalier, public");
		assert.equal(category({ ...CENTRE, category: "365", kind: "hospital", sector: "non-profit" }), "Établissement de soins pluridisciplinaire, privé à but non lucratif");
		assert.equal(category({ ...CENTRE, category: "128", kind: "clinic", sector: "commercial" }), "Établissement de soins chirurgicaux, privé");
		assert.equal(category({ ...CENTRE, sector: null }), "Centre de santé");
	});

	it("keeps the kind of a clinic", () =>
	{
		const { points } = gatherPoints({ practices: [], facilities: [{ ...CENTRE, category: "128", kind: "clinic", sector: "commercial" }], places: new Map() });

		assert.equal(points[0]?.kind, "clinic");
	});

	it("writes the address itself when the address base did not find it", () =>
	{
		const { points } = gatherPoints({ practices: [], facilities: [CENTRE], places: new Map() });

		assert.equal((points[0] as { address: string }).address, "12 bis RUE FICTIVE, 75015 Paris");
	});

	it("takes the address base position for a site FINESS+ could not place", () =>
	{
		const { points } = gatherPoints({
			practices: [],
			facilities: [{ ...CENTRE, position: null }],
			places: places(["12 bis RUE FICTIVE", "75115", {
				id: "75115_0002_00012_bis",
				label: "12 bis Rue Fictive 75015 Paris",
				position: { lat: 48.841111, lon: 2.301111 },
			}]),
		});

		assert.deepEqual([points[0]?.lat, points[0]?.lon], [48.84111, 2.30111]);
	});

	it("lists a site no one could place", () =>
	{
		const lost = { ...CENTRE, position: null };
		const { points, unplaced } = gatherPoints({ practices: [], facilities: [lost], places: new Map() });

		assert.deepEqual(points, []);
		assert.deepEqual(unplaced.facilities, [lost]);
	});

	it("writes the commune of a site outside Paris when the address base did not find it", () =>
	{
		const { points } = gatherPoints({ practices: [], facilities: [{ ...CENTRE, postcode: "92000", citycode: "92050" }], places: new Map() });

		assert.equal((points[0] as { address: string; place: string }).address, "12 bis RUE FICTIVE, 92000 Nanterre");
		assert.equal((points[0] as { place: string }).place, "92050");
	});

	it("refuses an address outside the region, or in Paris as a whole", () =>
	{
		for (const citycode of ["69123", "75056"])
		{
			assert.throws(() => gatherPoints({ practices: [], facilities: [{ ...CENTRE, citycode }], places: new Map() }), new RegExp(citycode));
			assert.throws(() => gatherPoints({ practices: [{ ...practice("1", "dentist"), citycode }], facilities: [], places: new Map() }), new RegExp(citycode));
		}
	});
});

describe("order of the points", () =>
{
	it("goes by INSEE code, districts of Paris first, then hospitals, clinics, health centres, dentists, opticians, hearing aids, then address", () =>
	{
		const door = (id: string, label: string): Place => ({ id, label, position: { lat: 48.86, lon: 2.35 } });
		const { points } = gatherPoints({
			practices: [
				{ person: "1", profession: "audiologist", street: "2 Rue B", postcode: "75001", citycode: "75101" },
				{ person: "2", profession: "dentist", street: "9 Rue Z", postcode: "75001", citycode: "75101" },
				{ person: "3", profession: "dentist", street: "1 Rue A", postcode: "75001", citycode: "75101" },
				{ person: "4", profession: "optician", street: "1 Rue É", postcode: "75020", citycode: "75120" },
			],
			facilities: [
				{ ...CENTRE, finess: "750000002", name: "HOPITAL FICTIF", category: "355", kind: "hospital", sector: "public", street: "5 Rue H", postcode: "75020", citycode: "75120" },
				{ ...CENTRE, finess: "750000003", name: "CLINIQUE FICTIVE", category: "128", kind: "clinic", sector: "commercial", street: "6 Rue K", postcode: "75001", citycode: "75101" },
				{ ...CENTRE, street: "3 Rue C", postcode: "75001", citycode: "75101" },
			],
			places: places(
				["2 Rue B", "75101", door("b", "2 Rue B 75001 Paris")],
				["9 Rue Z", "75101", door("z", "9 Rue Z 75001 Paris")],
				["1 Rue A", "75101", door("a", "1 Rue A 75001 Paris")],
				["1 Rue É", "75120", door("e", "1 Rue É 75020 Paris")],
			),
		});

		assert.deepEqual(points.map((point: CarePoint) => `${point.place} ${point.kind} ${point.address}`), [
			"75101 clinic 6 Rue K, 75001 Paris",
			"75101 health-centre 3 Rue C, 75001 Paris",
			"75101 dentist 1 Rue A 75001 Paris",
			"75101 dentist 9 Rue Z 75001 Paris",
			"75101 audiologist 2 Rue B 75001 Paris",
			"75120 hospital 5 Rue H, 75020 Paris",
			"75120 optician 1 Rue É 75020 Paris",
		]);
	});

	it("puts number 9 before number 10", () =>
	{
		const { points } = gatherPoints({
			practices: [],
			facilities: [
				{ ...CENTRE, street: "10 Rue C" },
				{ ...CENTRE, street: "9 Rue C" },
			],
			places: new Map(),
		});

		assert.deepEqual(points.map((point) => point.address), ["9 Rue C, 75015 Paris", "10 Rue C, 75015 Paris"]);
	});
});

describe("places of the points", () =>
{
	it("name each place that has a point, once, with its department and whether it is in the Grand Paris", () =>
	{
		assert.deepEqual(placesOf([
			{ kind: "dentist", count: 1, address: "1 Rue A 75020 Paris", place: "75120", lat: 48.86, lon: 2.39 },
			{ kind: "optician", count: 1, address: "2 Rue A 75020 Paris", place: "75120", lat: 48.86, lon: 2.39 },
			{ kind: "dentist", count: 1, address: "3 Rue B 78000 Versailles", place: "78646", lat: 48.8, lon: 2.13 },
		]), {
			"75120": { name: "20e arrondissement", department: "75", grandParis: true },
			"78646": { name: "Versailles", department: "78", grandParis: false },
		});
	});
});
