import type { CareFile } from "../../domain/care/file.ts";
import { DEPARTMENTS, inZone, type Zone } from "../../domain/care/region.ts";
import type { CarePoint } from "../../domain/care/points.ts";
import { formatIsoDate } from "../../domain/documents/dates.ts";
import type { CheckStatus } from "../../domain/documents/types.ts";

/** What can be looked for, the professions first. */
export const KIND_CHOICES: readonly { kind: CarePoint["kind"]; label: string }[] = [
	{ kind: "dentist", label: "Chirurgiens-dentistes" },
	{ kind: "optician", label: "Opticiens-lunetiers" },
	{ kind: "audiologist", label: "Audioprothésistes" },
	{ kind: "hospital", label: "Hôpitaux" },
	{ kind: "clinic", label: "Cliniques" },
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

/** A group of the list of places: a department, or no group for the districts of Paris alone. */
export type PlaceGroup = { label: string | null; places: { code: string; name: string }[] };

/**
 * The places of a zone that have points, for the list of the page: the districts of Paris
 * in their order; in a wider zone, by department, the districts first, then the communes
 * by name as a French reader sorts them.
 */
export function placeGroups(places: CareFile["places"], zone: Zone): PlaceGroup[]
{
	const inside = Object.entries(places).filter(([, place]) => inZone(place, zone));
	const groups = DEPARTMENTS.map((department) => ({
		label: `${department.name} (${department.code})`,
		places: inside
			.filter(([, place]) => place.department === department.code)
			.map(([code, place]) => ({ code, name: place.name }))
			.sort((a, b) => department.code === "75" ? a.code.localeCompare(b.code) : a.name.localeCompare(b.name, "fr")),
	})).filter((group) => group.places.length > 0);

	return zone === "paris" ? groups.map((group) => ({ ...group, label: null })) : groups;
}

/** The first choice of the list of places: the whole zone. */
export function allPlacesLabel(zone: Zone): string
{
	return zone === "paris" ? "Tous les arrondissements" : "Toutes les communes";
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

/** Under the answer of a quote: another professional, on the care list. The note says what the list is not. */
export const SECOND_OPINION = {
	title: "Un second avis\u00a0?",
	links: {
		dentist: "Trouver un autre dentiste à Paris",
		optician: "Trouver un autre opticien à Paris",
		audiologist: "Trouver un autre audioprothésiste à Paris",
	},
	note: "La carte des soins donne des adresses d’annuaires publics, sans classement ni recommandation.",
} as const;

/** Another professional is offered when the quote raises a question for the one who wrote it, and not when it only agrees or lacks values. */
export function offersSecondOpinion(checks: readonly { status: CheckStatus }[]): boolean
{
	return checks.some((check) => check.status === "needs-review");
}
