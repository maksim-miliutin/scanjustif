import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { FACILITY_CATEGORIES, readFinessLine } from "../../src/domain/care/finess.ts";

interface Address
{
	usageAdresse: string;
	numeroVoie?: string;
	complementVoie?: string;
	typeVoie?: string;
	libelleVoie?: string;
	ligneQuatre?: string;
	cogCommune: string;
	codePostal: string;
	coordonneesGeographique?: Record<string, string>;
}

// The address where care is given (usage 03), as FINESS+ writes it.
const GEOGRAPHIC: Address = {
	usageAdresse: "03",
	numeroVoie: "12",
	complementVoie: "B",
	typeVoie: "R",
	libelleVoie: "FICTIVE",
	ligneQuatre: "12 RUE FICTIVE",
	cogCommune: "75115",
	codePostal: "75015",
	coordonneesGeographique: {
		coordonneeX: "6859000.00",
		coordonneeY: "648000.00",
		directionLatitude: "48.841234",
		directionLongitude: "2.301234",
		cleInInteropBAN: "75115_0000_00012_bis",
		scoreBAN: "0.97",
	},
};

// The reception desk (usage 06), elsewhere, with no coordinates.
const RECEPTION: Address = {
	usageAdresse: "06",
	numeroVoie: "1",
	typeVoie: "R",
	libelleVoie: "AUTRE",
	ligneQuatre: "1 RUE AUTRE",
	cogCommune: "75114",
	codePostal: "75014",
};

function site(changes: Record<string, unknown> = {}, addresses: readonly Address[] = [RECEPTION, GEOGRAPHIC]): string
{
	return JSON.stringify({
		informationsGeneralesEGE: {
			egeId: "1",
			numFinessEge: "750000001",
			nomEgeCourt: "CDS FICTIF",
			nomEgeLong: "CENTRE DE SANTE FICTIF",
		},
		categorieentiteGeographiqueExercice: "124",
		etatObjet: "A",
		adresse: addresses,
		...changes,
	});
}

function at(changes: Partial<Address>): Address[]
{
	return [RECEPTION, { ...GEOGRAPHIC, ...changes }];
}

describe("FINESS+ site", () =>
{
	it("keeps an open health centre in Paris at its geographic address", () =>
	{
		assert.deepEqual(readFinessLine(site()), {
			finess: "750000001",
			name: "CENTRE DE SANTE FICTIF",
			category: "124",
			kind: "health-centre",
			street: "12 bis RUE FICTIVE",
			postcode: "75015",
			citycode: "75115",
			position: { lat: 48.841234, lon: 2.301234 },
		});
	});

	it("sorts hospitals and health centres by their category", () =>
	{
		assert.equal(readFinessLine(site({ categorieentiteGeographiqueExercice: "355" }))?.kind, "hospital");
		assert.equal(readFinessLine(site({ categorieentiteGeographiqueExercice: "101" }))?.kind, "hospital");
		assert.equal(readFinessLine(site({ categorieentiteGeographiqueExercice: "603" }))?.kind, "health-centre");
	});

	it("leaves out the categories the map does not show", () =>
	{
		// Nursing home, pharmacy, imaging centre, follow-up care.
		for (const category of ["500", "620", "698", "109"])
		{
			assert.equal(readFinessLine(site({ categorieentiteGeographiqueExercice: category })), null, category);
		}
	});

	it("gives every shown category a kind and a French label", () =>
	{
		for (const [code, category] of Object.entries(FACILITY_CATEGORIES))
		{
			assert.match(code, /^\d{3}$/);
			assert.ok(category.kind === "hospital" || category.kind === "health-centre", code);
			assert.ok(category.label.length > 0, code);
		}
	});

	it("leaves out a site that is no longer open", () =>
	{
		assert.equal(readFinessLine(site({ etatObjet: "I" })), null);
		assert.equal(readFinessLine(site({ etatObjet: undefined })), null);
	});

	it("leaves out a site with only a reception address", () =>
	{
		assert.equal(readFinessLine(site({}, [RECEPTION])), null);
		assert.equal(readFinessLine(site({}, [])), null);
	});

	it("leaves out a site outside the twenty districts of Paris", () =>
	{
		assert.equal(readFinessLine(site({}, at({ cogCommune: "92050", codePostal: "92000" }))), null);
	});

	it("takes the position only when the address was matched with a score of 0.8 or more", () =>
	{
		const scored = (score: string) => at({ coordonneesGeographique: { ...GEOGRAPHIC.coordonneesGeographique, scoreBAN: score } });

		assert.deepEqual(readFinessLine(site({}, scored("0.8")))?.position, { lat: 48.841234, lon: 2.301234 });
		assert.equal(readFinessLine(site({}, scored("0.79")))?.position, null);
		assert.equal(readFinessLine(site({}, scored("")))?.position, null);
		assert.equal(readFinessLine(site({}, at({ coordonneesGeographique: undefined })))?.position, null);
	});

	it("writes the street from its parts when the address line is missing", () =>
	{
		assert.equal(readFinessLine(site({}, at({ ligneQuatre: undefined })))?.street, "12 bis R FICTIVE");
	});

	it("does not repeat an index the address line already carries", () =>
	{
		assert.equal(readFinessLine(site({}, at({ ligneQuatre: "12 BIS RUE FICTIVE" })))?.street, "12 BIS RUE FICTIVE");
		assert.equal(readFinessLine(site({}, at({ complementVoie: " " })))?.street, "12 RUE FICTIVE");
	});

	it("leaves out a site whose address names no street", () =>
	{
		assert.equal(readFinessLine(site({}, at({ ligneQuatre: "", libelleVoie: "" }))), null);
	});

	it("falls back on the short name", () =>
	{
		const short = site({ informationsGeneralesEGE: { numFinessEge: "750000001", nomEgeCourt: "CDS FICTIF", nomEgeLong: " " } });

		assert.equal(readFinessLine(short)?.name, "CDS FICTIF");
	});

	it("stops on a line that is not JSON", () =>
	{
		assert.throws(() => readFinessLine("{\"etatObjet\":"));
	});
});
