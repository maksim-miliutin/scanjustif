import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { parisDistrict, streetOf } from "../../src/domain/care/address.ts";

describe("Paris districts", () =>
{
	it("number the twenty district codes from 1 to 20", () =>
	{
		assert.equal(parisDistrict("75101"), 1);
		assert.equal(parisDistrict("75116"), 16);
		assert.equal(parisDistrict("75120"), 20);
	});

	it("know no district outside them", () =>
	{
		for (const code of ["75100", "75121", "75056", "75020", "7510", "751011", "93066", ""])
		{
			assert.equal(parisDistrict(code), null, code);
		}
	});
});

describe("street", () =>
{
	it("joins the number, the index, the type of way and its name", () =>
	{
		assert.equal(streetOf({ number: "7", repeat: "Q", wayType: "Rue", way: "DU DOME" }), "7 quater Rue DU DOME");
		assert.equal(streetOf({ number: "7", repeat: "C", wayType: "", way: "R DU DOME" }), "7 quinquies R DU DOME");
	});

	it("keeps an index it does not know as written", () =>
	{
		assert.equal(streetOf({ number: "7", repeat: "A", wayType: "Rue", way: "DU DOME" }), "7 A Rue DU DOME");
	});

	it("goes without the number", () =>
	{
		assert.equal(streetOf({ number: " ", repeat: "", wayType: "Place", way: "DE LA NATION" }), "Place DE LA NATION");
	});

	it("is empty without the name of the way", () =>
	{
		assert.equal(streetOf({ number: "7", repeat: "", wayType: "Rue", way: "" }), "");
	});
});
