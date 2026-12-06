import type { CareFile } from "../../domain/care/file.ts";
import type { CarePoint } from "../../domain/care/points.ts";
import { formatIsoDate } from "../../domain/documents/dates.ts";

/** What can be looked for, the professions first. */
export const KIND_CHOICES: readonly { kind: CarePoint["kind"]; label: string }[] = [
	{ kind: "dentist", label: "Chirurgiens-dentistes" },
	{ kind: "optician", label: "Opticiens-lunetiers" },
	{ kind: "audiologist", label: "Audioprothésistes" },
	{ kind: "hospital", label: "Hôpitaux et cliniques" },
	{ kind: "health-centre", label: "Centres de santé" },
];

const PEOPLE = {
	dentist: ["chirurgien-dentiste", "chirurgiens-dentistes"],
	optician: ["opticien-lunetier", "opticiens-lunetiers"],
	audiologist: ["audioprothésiste", "audioprothésistes"],
} as const;

/** What a point is called: how many practitioners are at an address, never who, or the name of a site. */
export function pointTitle(point: CarePoint): string
{
	if ("name" in point)
	{
		return point.name;
	}

	const [one, many] = PEOPLE[point.kind];

	return `${point.count} ${point.count === 1 ? one : many}`;
}

export function districtName(district: number): string
{
	return district === 1 ? "1er arrondissement" : `${district}e arrondissement`;
}

/** How many addresses the filter found. A space, not a comma, between the thousands. */
export function resultsLine(count: number): string
{
	if (count === 0)
	{
		return "Aucune adresse.";
	}

	const grouped = String(count).replace(/\B(?=(\d{3})+(?!\d))/g, "\u00A0");

	return `${grouped} ${count === 1 ? "adresse" : "adresses"}.`;
}

/** From when the data are. */
export function sourcesLine(sources: CareFile["sources"]): string
{
	return `Données : professionnels au ${formatIsoDate(sources.rpps)} (RPPS), établissements au ${formatIsoDate(sources.finess)} (FINESS).`;
}
