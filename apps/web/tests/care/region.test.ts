import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { PARIS_BOX } from "../../src/domain/care/area.ts";
import { COMMUNES, COMMUNES_SOURCE } from "../../src/domain/care/communes.ts";
import { regionPlace } from "../../src/domain/care/place.ts";
import { DEPARTMENTS, inZone, ZONE_BOXES, ZONES, zoneLabel } from "../../src/domain/care/region.ts";

describe("the communes of Île-de-France", () =>
{
	it("come from the package of Etalab, one entry by INSEE code", () =>
	{
		assert.match(COMMUNES_SOURCE, /^@etalab\/decoupage-administratif \d+\.\d+\.\d+$/);
		assert.equal(new Set(COMMUNES.map(([code]) => code)).size, COMMUNES.length);
		for (const [code, name, metropolis] of COMMUNES)
		{
			assert.match(code, /^(751(0[1-9]|1\d|20)|(77|78|91|92|93|94|95)\d{3})$/, code);
			assert.ok(name.trim() === name && name.length > 0, code);
			assert.ok(metropolis === 0 || metropolis === 1, code);
		}
	});

	it("count the twenty districts of Paris and the communes of the seven other departments", () =>
	{
		const by = (department: string) => COMMUNES.filter(([code]) => code.startsWith(department)).length;
		assert.deepEqual(DEPARTMENTS.map((department) => [department.code, by(department.code)]), [
			["75", 20], ["77", 507], ["78", 259], ["91", 194], ["92", 36], ["93", 39], ["94", 47], ["95", 183],
		]);
	});

	it("put in the Métropole du Grand Paris the districts, the three inner departments, Argenteuil and six communes of Essonne", () =>
	{
		const metropolis = COMMUNES.filter(([, , inside]) => inside === 1).map(([code]) => code);
		assert.equal(metropolis.length, 20 + 36 + 39 + 47 + 1 + 6);
		assert.deepEqual(metropolis.filter((code) => /^(77|78|91|95)/.test(code)), ["91027", "91326", "91432", "91479", "91589", "91687", "95018"]);
	});
});

describe("a place of the region", () =>
{
	it("is found by its INSEE code, with its name, department and whether it is in the Grand Paris", () =>
	{
		assert.deepEqual(regionPlace("75114"), { code: "75114", name: "14e arrondissement", department: "75", grandParis: true });
		assert.deepEqual(regionPlace("75101")?.name, "1er arrondissement");
		assert.deepEqual(regionPlace("92012"), { code: "92012", name: "Boulogne-Billancourt", department: "92", grandParis: true });
		assert.deepEqual(regionPlace("95018"), { code: "95018", name: "Argenteuil", department: "95", grandParis: true });
		assert.deepEqual(regionPlace("78646"), { code: "78646", name: "Versailles", department: "78", grandParis: false });
		assert.deepEqual(regionPlace("77284")?.name, "Meaux");
	});

	it("is not Paris as a whole, a town of another region, or a code that is not one", () =>
	{
		for (const code of ["75056", "75121", "69123", "60001", "", "7511", "92012 "])
		{
			assert.equal(regionPlace(code), null, code);
		}
	});
});

describe("the zones of the map", () =>
{
	const place = (department: string, grandParis: boolean) => ({ department, grandParis });

	it("are Paris, the Grand Paris and the whole of Île-de-France, each named in French", () =>
	{
		assert.deepEqual(ZONES, ["paris", "grand-paris", "ile-de-france"]);
		assert.deepEqual(ZONES.map(zoneLabel), ["Paris", "Grand Paris", "Île-de-France"]);
	});

	it("hold each one the one before", () =>
	{
		assert.ok(inZone(place("75", true), "paris"));
		assert.ok(inZone(place("75", true), "grand-paris") && inZone(place("75", true), "ile-de-france"));
		assert.ok(!inZone(place("92", true), "paris") && inZone(place("92", true), "grand-paris"));
		assert.ok(!inZone(place("78", false), "grand-paris") && inZone(place("78", false), "ile-de-france"));
	});

	it("name the eight departments with their numbers", () =>
	{
		assert.deepEqual(DEPARTMENTS.map((department) => `${department.name} (${department.code})`), [
			"Paris (75)", "Seine-et-Marne (77)", "Yvelines (78)", "Essonne (91)",
			"Hauts-de-Seine (92)", "Seine-Saint-Denis (93)", "Val-de-Marne (94)", "Val-d’Oise (95)",
		]);
	});

	it("have frames that hold one another, Paris first", () =>
	{
		assert.deepEqual(ZONE_BOXES.paris, PARIS_BOX);
		const holds = (outer: typeof PARIS_BOX, inner: typeof PARIS_BOX) => outer.west <= inner.west && outer.south <= inner.south && outer.east >= inner.east && outer.north >= inner.north;
		assert.ok(holds(ZONE_BOXES["grand-paris"], ZONE_BOXES.paris));
		assert.ok(holds(ZONE_BOXES["ile-de-france"], ZONE_BOXES["grand-paris"]));
		// The region runs from Mantes to Provins, from the Oise to the Loiret.
		assert.ok(ZONE_BOXES["ile-de-france"].west < 1.45 && ZONE_BOXES["ile-de-france"].east > 3.56);
		assert.ok(ZONE_BOXES["ile-de-france"].south < 48.12 && ZONE_BOXES["ile-de-france"].north > 49.24);
	});
});
