import { MIN_ADDRESS_SCORE, parisDistrict, repeatWord, streetOf } from "./address.ts";
import type { Facility, FacilityKind, Position } from "./types.ts";

/**
 * Categories of the FINESS sites on the map (table TRE_R66 of the NOS, updated
 * 2 November 2026). Hospitals and clinics on one side, health centres on the other;
 * follow-up care (109), long stays (362), imaging (698), pharmacies and laboratories stay off.
 * https://mos.esante.gouv.fr/NOS/TRE_R66-CategorieEtablissement/
 */
export const FACILITY_CATEGORIES: Readonly<Record<string, { kind: FacilityKind; label: string }>> = {
	"101": { kind: "hospital", label: "Centre hospitalier régional" },
	"106": { kind: "hospital", label: "Centre hospitalier, ex-hôpital local" },
	"114": { kind: "hospital", label: "Hôpital des armées" },
	"122": { kind: "hospital", label: "Établissement de soins obstétriques et chirurgico-gynécologiques" },
	"128": { kind: "hospital", label: "Établissement de soins chirurgicaux" },
	"129": { kind: "hospital", label: "Établissement de soins médicaux" },
	"131": { kind: "hospital", label: "Centre de lutte contre le cancer" },
	"355": { kind: "hospital", label: "Centre hospitalier" },
	"365": { kind: "hospital", label: "Établissement de soins pluridisciplinaire" },
	"124": { kind: "health-centre", label: "Centre de santé" },
	"125": { kind: "health-centre", label: "Centre de santé dentaire" },
	"603": { kind: "health-centre", label: "Maison de santé" },
};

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
 * open, in Paris and of a category on the map, else null. A line that is not JSON throws.
 */
export function readFinessLine(line: string): Facility | null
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
	if (!address || parisDistrict(citycode) === null)
	{
		return null;
	}

	const street = streetOfSite(address);
	if (street === "")
	{
		return null;
	}

	const general = site.informationsGeneralesEGE;

	return {
		finess: text(general?.numFinessEge),
		name: text(general?.nomEgeLong) || text(general?.nomEgeCourt),
		category,
		kind: shown.kind,
		street,
		postcode: text(address.codePostal),
		citycode,
		position: positionOf(address),
	};
}
