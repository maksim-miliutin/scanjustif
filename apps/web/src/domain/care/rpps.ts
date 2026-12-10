import { streetOf } from "./address.ts";
import { regionPlace } from "./place.ts";
import type { Practice, Profession } from "./types.ts";

/**
 * Reads the open RPPS extract of the Annuaire Santé (ANS), file
 * ps-libreacces-personne-activite.txt on data.gouv.fr: one line per activity, fields
 * separated by "|". Only the columns below are read; names, firms and phones are not.
 * https://www.data.gouv.fr/datasets/annuaire-sante-extractions-des-donnees-en-libre-acces-des-professionnels-intervenant-dans-le-systeme-de-sante-rpps
 */
const SEPARATOR = "|";

/** Profession codes of the TRE_G15 table, as the file writes them. */
export const RPPS_PROFESSIONS: Readonly<Record<string, Profession>> = {
	"40": "dentist",
	"28": "optician",
	"26": "audiologist",
};

/** Care given to patients; the other kinds are teaching, management and the like. */
const CARE_ACTIVITY = "GENR01";

const NEEDED = {
	person: "Identifiant PP",
	profession: "Code profession",
	activity: "Code genre activité",
	number: "Numéro Voie (coord. structure)",
	repeat: "Indice répétition voie (coord. structure)",
	wayType: "Libellé type de voie (coord. structure)",
	way: "Libellé Voie (coord. structure)",
	postcode: "Code postal (coord. structure)",
	citycode: "Code commune (coord. structure)",
} as const;

type Field = keyof typeof NEEDED;

/** Where each needed column sits, found from the header so that a new column does not shift them. */
export type RppsColumns = {
	readonly at: Readonly<Record<Field, number>>;
	/** Fields a line must have to reach every needed column. */
	readonly width: number;
};

function split(line: string): string[]
{
	return line.replace(/\r$/, "").split(SEPARATOR);
}

export function readRppsHeader(line: string): RppsColumns
{
	const names = split(line.replace(/^﻿/, "")).map((name) => name.trim());
	const missing = Object.values(NEEDED).filter((name) => !names.includes(name));
	if (missing.length > 0)
	{
		throw new Error(`RPPS header lacks ${missing.join(", ")}`);
	}

	const at = Object.fromEntries(Object.entries(NEEDED).map(([field, name]) => [field, names.indexOf(name)])) as Record<Field, number>;

	return { at, width: Math.max(...Object.values(at)) + 1 };
}

/**
 * The activity of a dentist, optician or hearing aid audiologist giving care in Île-de-France,
 * or null for any other line. A line too short for the header throws: read on, every
 * address after it would be taken from the wrong column.
 */
export function readRppsLine(line: string, columns: RppsColumns): Practice | null
{
	const fields = split(line);
	if (fields.length < columns.width)
	{
		throw new Error(`RPPS line has ${fields.length} fields, the header needs ${columns.width}`);
	}

	const field = (name: Field) => (fields[columns.at[name]] ?? "").trim();

	const profession = RPPS_PROFESSIONS[field("profession")];
	if (!profession || field("activity") !== CARE_ACTIVITY)
	{
		return null;
	}

	const citycode = field("citycode");
	if (regionPlace(citycode) === null)
	{
		return null;
	}

	const street = streetOf({ number: field("number"), repeat: field("repeat"), wayType: field("wayType"), way: field("way") });
	if (street === "")
	{
		return null;
	}

	return { person: field("person"), profession, street, postcode: field("postcode"), citycode };
}
