import { MIN_ADDRESS_SCORE, repeatWord, streetOf } from "./address.ts";
import { regionPlace } from "./place.ts";
import type { Facility, Position, Sector, UnsortedSite } from "./types.ts";

/**
 * Categories of the FINESS sites on the map (table TRE_R66 of the NOS, updated
 * 2 November 2026). Hospitals and clinics on one side, told apart by their legal status,
 * health centres on the other; follow-up care (109), long stays (362), imaging (698),
 * pharmacies and laboratories stay off.
 * https://mos.esante.gouv.fr/NOS/TRE_R66-CategorieEtablissement/
 */
export const FACILITY_CATEGORIES: Readonly<Record<string, { group: "hospital" | "health-centre"; label: string }>> = {
	"101": { group: "hospital", label: "Centre hospitalier régional" },
	"106": { group: "hospital", label: "Centre hospitalier, ex-hôpital local" },
	"114": { group: "hospital", label: "Hôpital des armées" },
	"122": { group: "hospital", label: "Établissement de soins obstétriques et chirurgico-gynécologiques" },
	"128": { group: "hospital", label: "Établissement de soins chirurgicaux" },
	"129": { group: "hospital", label: "Établissement de soins médicaux" },
	"131": { group: "hospital", label: "Centre de lutte contre le cancer" },
	"355": { group: "hospital", label: "Centre hospitalier" },
	"365": { group: "hospital", label: "Établissement de soins pluridisciplinaire" },
	"124": { group: "health-centre", label: "Centre de santé" },
	"125": { group: "health-centre", label: "Centre de santé dentaire" },
	"603": { group: "health-centre", label: "Maison de santé" },
};

/**
 * The legal statuses of FINESS (table TRE_R400), by the group they belong to: 1000, the
 * State, public bodies and public hospitals; 2100, private bodies that make no profit
 * (social security, mutual societies, associations, foundations, congregations); 2200,
 * companies and private practitioners. "000" (being checked), 90 (a foreign entity), the
 * grouping codes and the codes of the RPPS only have no sector.
 * https://smt.esante.gouv.fr/fhir/CodeSystem/tre-r400-finess-statut-juridique
 */
const SECTORS: Readonly<Record<Sector, readonly string[]>> = {
	public: ["01", "02", "03", "04", "05", "06", "07", "08", "10", "11", "12", "13", "14", "15", "16", "17", "18", "19", "20", "21", "22", "23", "24", "25", "26", "27", "28", "29", "30"],
	"non-profit": ["40", "41", "42", "43", "44", "45", "46", "47", "48", "49", "50", "51", "52", "60", "61", "62", "63", "64", "65", "66", "89"],
	commercial: ["70", "71", "72", "73", "74", "75", "76", "77", "78", "79", "80", "85", "86", "87", "88", "91", "93", "95"],
};

/** The sector of a legal status of FINESS, or null for a status that does not say. */
export function sectorOf(status: string): Sector | null
{
	for (const [sector, codes] of Object.entries(SECTORS) as [Sector, readonly string[]][])
	{
		if (codes.includes(status))
		{
			return sector;
		}
	}

	return null;
}

/** State of a site that is open (table TRE_R386). */
const OPEN = "A";

/** "Adresse géographique du lieu d'exercice" (table TRE_r377); the others are postal, reception or annex addresses. */
const GEOGRAPHIC = "03";

// The fields read from one site of the FINESS+ structures flow, schema schema-structures-v1.json
// of github.com/ansforge/finess. Everything is optional: the file is checked here, not trusted.
type Address = {
	usageAdresse?: string;
	numeroVoie?: string;
	complementVoie?: string;
	typeVoie?: string;
	libelleVoie?: string;
	ligneQuatre?: string;
	cogCommune?: string;
	codePostal?: string;
	coordonneesGeographique?: {
		directionLatitude?: string;
		directionLongitude?: string;
		scoreBAN?: string;
	};
};

type Site = {
	informationsGeneralesEGE?: {
		numFinessEge?: string;
		nomEgeCourt?: string;
		nomEgeLong?: string;
	};
	categorieentiteGeographiqueExercice?: string;
	etatObjet?: string;
	adresse?: Address[] | Address;
	/** Not a field of FINESS+: the filter copies here the legal status of the entity that runs the site. */
	statutJuridiqueEj?: string;
};

function text(value: unknown): string
{
	return typeof value === "string" ? value.trim() : "";
}

function geographicAddress(site: Site): Address | null
{
	const all = Array.isArray(site.adresse) ? site.adresse : site.adresse ? [site.adresse] : [];

	return all.find((address) => text(address.usageAdresse) === GEOGRAPHIC) ?? null;
}

// The address line spells the type of way out but drops the repeat index, which is kept
// apart: "12 RUE FICTIVE" with "B" is number 12 bis. Without the line, the parts are joined.
function streetOfSite(address: Address): string
{
	const number = text(address.numeroVoie);
	const index = text(address.complementVoie);
	const line = text(address.ligneQuatre).replace(/\s+/g, " ");
	if (line === "")
	{
		return streetOf({ number, repeat: index, wayType: text(address.typeVoie), way: text(address.libelleVoie) });
	}

	if (number === "" || index === "" || !line.startsWith(number + " "))
	{
		return line;
	}

	const word = repeatWord(index);
	const next = line.slice(number.length + 1).split(" ")[0]?.toUpperCase();
	if (next === word.toUpperCase() || next === index.toUpperCase())
	{
		return line;
	}

	return `${number} ${word}${line.slice(number.length)}`;
}

function positionOf(address: Address): Position | null
{
	const found = address.coordonneesGeographique;
	const lat = Number(text(found?.directionLatitude) || NaN);
	const lon = Number(text(found?.directionLongitude) || NaN);
	const score = Number(text(found?.scoreBAN) || NaN);
	if (!Number.isFinite(lat) || !Number.isFinite(lon) || !(score >= MIN_ADDRESS_SCORE))
	{
		return null;
	}

	return { lat, lon };
}

/**
 * One line of the NDJSON cut from the FINESS+ file (one EGE per line): the site if it is
 * open, in Île-de-France and of a category on the map, else null. A hospital or a clinic whose
 * legal status says neither comes back unsorted. A line that is not JSON throws.
 */
export function readFinessLine(line: string): Facility | UnsortedSite | null
{
	const site = JSON.parse(line) as Site;

	const category = text(site.categorieentiteGeographiqueExercice);
	const shown = FACILITY_CATEGORIES[category];
	if (!shown || text(site.etatObjet) !== OPEN)
	{
		return null;
	}

	const address = geographicAddress(site);
	const citycode = text(address?.cogCommune);
	if (!address || regionPlace(citycode) === null)
	{
		return null;
	}

	const street = streetOfSite(address);
	if (street === "")
	{
		return null;
	}

	const general = site.informationsGeneralesEGE;
	const found = {
		finess: text(general?.numFinessEge),
		name: text(general?.nomEgeLong) || text(general?.nomEgeCourt),
		category,
		street,
		postcode: text(address.codePostal),
		citycode,
		position: positionOf(address),
	};

	// FINESS+ pads some codes with spaces ("R   " for a type of way): the status is read without them.
	const status = text(site.statutJuridiqueEj);
	const sector = sectorOf(status);
	if (shown.group === "health-centre")
	{
		return { ...found, kind: "health-centre", sector };
	}

	if (sector === null)
	{
		return { ...found, kind: "unsorted", status };
	}

	return { ...found, kind: sector === "commercial" ? "clinic" : "hospital", sector };
}
