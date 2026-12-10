import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { FACILITY_CATEGORIES, readFinessLine, sectorOf } from "../../src/domain/care/finess.ts";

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
		// The legal status of the entity that runs the site, which the filter of FINESS+ copies on each site: an association.
		statutJuridiqueEj: "60",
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
			sector: "non-profit",
			street: "12 bis RUE FICTIVE",
			postcode: "75015",
			citycode: "75115",
			position: { lat: 48.841234, lon: 2.301234 },
		});
	});

	it("sorts hospitals from clinics by the legal status of their entity, and health centres by their category", () =>
	{
		const sorted = (category: string, status: string) => readFinessLine(site({ categorieentiteGeographiqueExercice: category, statutJuridiqueEj: status }))?.kind;

		// A town's hospital, a regional one, a hospital run by a foundation, by a mutual society, by an association.
		assert.equal(sorted("355", "13"), "hospital");
		assert.equal(sorted("101", "15"), "hospital");
		assert.equal(sorted("365", "63"), "hospital");
		assert.equal(sorted("129", "47"), "hospital");
		assert.equal(sorted("131", "61"), "hospital");
		// A company: an S.A.S., an S.A.R.L., an S.A.
		assert.equal(sorted("365", "95"), "clinic");
		assert.equal(sorted("128", "72"), "clinic");
		assert.equal(sorted("122", "73"), "clinic");
		// A status written with spaces around it, as FINESS+ pads some codes.
		assert.equal(sorted("355", " 13 "), "hospital");
		// A health centre stays one, whoever runs it.
		assert.equal(sorted("603", "95"), "health-centre");
		assert.equal(sorted("124", "03"), "health-centre");
	});

	it("keeps apart a hospital or clinic whose legal status is not known, with the status it has", () =>
	{
		for (const status of ["000", "90", "", "XX"])
		{
			const found = readFinessLine(site({ categorieentiteGeographiqueExercice: "365", statutJuridiqueEj: status }));
			assert.equal(found?.kind, "unsorted", status);
			assert.equal(found?.kind === "unsorted" ? found.status : null, status);
		}

		const without = readFinessLine(site({ categorieentiteGeographiqueExercice: "355", statutJuridiqueEj: undefined }));
		assert.equal(without?.kind, "unsorted");
	});

	it("keeps a health centre whose legal status is not known, without a sector", () =>
	{
		const found = readFinessLine(site({ statutJuridiqueEj: "000" }));
		assert.equal(found?.kind, "health-centre");
		assert.equal(found?.kind === "health-centre" ? found.sector : undefined, null);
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
			assert.ok(category.group === "hospital" || category.group === "health-centre", code);
			assert.ok(category.label.length > 0, code);
		}
	});

	it("reads the sector of every legal status of FINESS (table TRE_R400)", () =>
	{
		const sectors = {
			public: ["01", "02", "03", "04", "05", "06", "07", "08", "10", "11", "12", "13", "14", "15", "16", "17", "18", "19", "20", "21", "22", "23", "24", "25", "26", "27", "28", "29", "30"],
			"non-profit": ["40", "41", "42", "43", "44", "45", "46", "47", "48", "49", "50", "51", "52", "60", "61", "62", "63", "64", "65", "66", "89"],
			commercial: ["70", "71", "72", "73", "74", "75", "76", "77", "78", "79", "80", "85", "86", "87", "88", "91", "93", "95"],
		} as const;
		for (const [sector, codes] of Object.entries(sectors))
		{
			for (const code of codes)
			{
				assert.equal(sectorOf(code), sector, code);
			}
		}

		// Being checked, a foreign entity, a grouping code, a code of the RPPS only, and none.
		for (const code of ["000", "90", "1000", "2200", "105", "", " 13", "9"])
		{
			assert.equal(sectorOf(code), null, code);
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

	it("keeps a site in a commune of the region, and leaves out one outside it or placed in Paris as a whole", () =>
	{
		assert.equal(readFinessLine(site({}, at({ cogCommune: "92050", codePostal: "92000" })))?.citycode, "92050");
		assert.equal(readFinessLine(site({}, at({ cogCommune: "69123", codePostal: "69001" }))), null);
		assert.equal(readFinessLine(site({}, at({ cogCommune: "75056", codePostal: "75001" }))), null);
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
