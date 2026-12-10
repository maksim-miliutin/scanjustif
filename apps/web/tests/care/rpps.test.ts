import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { readRppsHeader, readRppsLine } from "../../src/domain/care/rpps.ts";

// Column names as data.gouv.fr lists them for ps-libreacces-personne-activite.txt.
const HEADER = [
	"Type d'identifiant PP",
	"Identifiant PP",
	"Identification nationale PP",
	"Code civilité d'exercice",
	"Libellé civilité d'exercice",
	"Code civilité",
	"Libellé civilité",
	"Nom d'exercice",
	"Prénom d'exercice",
	"Code profession",
	"Libellé profession",
	"Code catégorie professionnelle",
	"Libellé catégorie professionnelle",
	"Code type savoir-faire",
	"Libellé type savoir-faire",
	"Code savoir-faire",
	"Libellé savoir-faire",
	"Code mode exercice",
	"Libellé mode exercice",
	"Numéro SIRET site",
	"Numéro SIREN site",
	"Numéro FINESS site",
	"Numéro FINESS établissement juridique",
	"Identifiant technique de la structure",
	"Raison sociale site",
	"Enseigne commerciale site",
	"Complément destinataire (coord. structure)",
	"Complément point géographique (coord. structure)",
	"Numéro Voie (coord. structure)",
	"Indice répétition voie (coord. structure)",
	"Code type de voie (coord. structure)",
	"Libellé type de voie (coord. structure)",
	"Libellé Voie (coord. structure)",
	"Mention distribution (coord. structure)",
	"Bureau cedex (coord. structure)",
	"Code postal (coord. structure)",
	"Code commune (coord. structure)",
	"Libellé commune (coord. structure)",
	"Code pays (coord. structure)",
	"Libellé pays (coord. structure)",
	"Téléphone (coord. structure)",
	"Téléphone 2 (coord. structure)",
	"Télécopie (coord. structure)",
	"Adresse e-mail (coord. structure)",
	"Code Département (structure)",
	"Libellé Département (structure)",
	"Ancien identifiant de la structure",
	"Autorité d'enregistrement",
	"Code secteur d'activité",
	"Libellé secteur d'activité",
	"Code section tableau pharmaciens",
	"Libellé section tableau pharmaciens",
	"Code rôle",
	"Libellé rôle",
	"Code genre activité",
	"Libellé genre activité",
];

// A fictitious dentist; every name in it is invented.
const DENTIST: Record<string, string> = {
	"Type d'identifiant PP": "8",
	"Identifiant PP": "10000000001",
	"Identification nationale PP": "810000000001",
	"Libellé civilité": "Madame",
	"Nom d'exercice": "FICTIVENOM",
	"Prénom d'exercice": "CAMILLE",
	"Code profession": "40",
	"Libellé profession": "Chirurgien-Dentiste",
	"Raison sociale site": "SELARL DOCTEUR FICTIVENOM",
	"Téléphone (coord. structure)": "0100000000",
	"Numéro Voie (coord. structure)": "39",
	"Code type de voie (coord. structure)": "AV",
	"Libellé type de voie (coord. structure)": "Avenue",
	"Libellé Voie (coord. structure)": "GAMBETTA",
	"Code postal (coord. structure)": "75020",
	"Code commune (coord. structure)": "75120",
	"Libellé commune (coord. structure)": "Paris 20e Arrondissement",
	"Code genre activité": "GENR01",
};

function line(values: Record<string, string>, header: readonly string[] = HEADER): string
{
	return header.map((name) => values[name] ?? "").join("|") + "|";
}

const columns = readRppsHeader(HEADER.join("|") + "|");

function read(changes: Record<string, string>)
{
	return readRppsLine(line({ ...DENTIST, ...changes }), columns);
}

describe("RPPS header", () =>
{
	it("finds the columns by name, whatever their order", () =>
	{
		const shuffled = [...HEADER].reverse();
		const found = readRppsHeader(shuffled.join("|"));

		assert.deepEqual(readRppsLine(line(DENTIST, shuffled), found), readRppsLine(line(DENTIST), columns));
	});

	it("reads a header that starts with a byte order mark", () =>
	{
		const found = readRppsHeader("﻿" + HEADER.join("|") + "\r");

		assert.equal(readRppsLine(line(DENTIST), found)?.profession, "dentist");
	});

	it("names each column it cannot find", () =>
	{
		const header = HEADER.filter((name) => name !== "Code genre activité" && name !== "Identifiant PP");

		assert.throws(() => readRppsHeader(header.join("|")), /Identifiant PP.*Code genre activité|Code genre activité.*Identifiant PP/);
	});
});

describe("RPPS line", () =>
{
	it("keeps the person, the profession and the place of a Paris dentist", () =>
	{
		assert.deepEqual(read({}), {
			person: "10000000001",
			profession: "dentist",
			street: "39 Avenue GAMBETTA",
			postcode: "75020",
			citycode: "75120",
		});
	});

	it("names opticians and hearing aid audiologists by their codes", () =>
	{
		assert.equal(read({ "Code profession": "28" })?.profession, "optician");
		assert.equal(read({ "Code profession": "26" })?.profession, "audiologist");
	});

	it("leaves out the other professions", () =>
	{
		assert.equal(read({ "Code profession": "10" }), null);
		assert.equal(read({ "Code profession": "21" }), null);
		assert.equal(read({ "Code profession": "" }), null);
	});

	it("leaves out an activity that is not care given to patients", () =>
	{
		assert.equal(read({ "Code genre activité": "GENR02" }), null);
		assert.equal(read({ "Code genre activité": "" }), null);
	});

	it("keeps a place in a commune of the region, outside Paris", () =>
	{
		assert.equal(read({ "Code commune (coord. structure)": "92012", "Code postal (coord. structure)": "92100" })?.citycode, "92012");
		assert.equal(read({ "Code commune (coord. structure)": "77284", "Code postal (coord. structure)": "77100" })?.citycode, "77284");
	});

	it("leaves out places outside Île-de-France", () =>
	{
		assert.equal(read({ "Code commune (coord. structure)": "69381" }), null);
		assert.equal(read({ "Code commune (coord. structure)": "60057" }), null);
		// The code of Paris as a whole says nothing of the district.
		assert.equal(read({ "Code commune (coord. structure)": "75056" }), null);
		assert.equal(read({ "Code commune (coord. structure)": "" }), null);
	});

	it("leaves out a place with no street name", () =>
	{
		assert.equal(read({ "Libellé Voie (coord. structure)": "  " }), null);
	});

	it("writes the repeat index as a word", () =>
	{
		assert.equal(read({ "Indice répétition voie (coord. structure)": "B" })?.street, "39 bis Avenue GAMBETTA");
		assert.equal(read({ "Indice répétition voie (coord. structure)": "T" })?.street, "39 ter Avenue GAMBETTA");
	});

	it("keeps the street as written when the type of way is only in its name", () =>
	{
		const found = read({ "Libellé type de voie (coord. structure)": "", "Libellé Voie (coord. structure)": "AV  GAMBETTA" });

		assert.equal(found?.street, "39 AV GAMBETTA");
	});

	it("reads a line without the separator at its end", () =>
	{
		const text = line(DENTIST).slice(0, -1);

		assert.equal(readRppsLine(text, columns)?.citycode, "75120");
	});

	it("stops on a line shorter than the header, rather than shifting the address", () =>
	{
		const text = line(DENTIST).split("|").slice(0, 30).join("|");

		assert.throws(() => readRppsLine(text, columns), /fields/);
	});

	it("never carries the name, the firm or the phone of the person", () =>
	{
		const text = JSON.stringify(read({}));

		for (const kept of ["FICTIVENOM", "CAMILLE", "Madame", "SELARL", "0100000000"])
		{
			assert.equal(text.includes(kept), false, kept);
		}
	});
});
