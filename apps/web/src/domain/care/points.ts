import { FACILITY_CATEGORIES } from "./finess.ts";
import { addressKey, type Place } from "./geocode.ts";
import { type RegionPlace, regionPlace } from "./place.ts";
import type { Facility, FacilityKind, Position, Practice, Profession, Sector } from "./types.ts";

/** A door where practitioners of one profession work: how many, never who. */
export type SpecialistPoint = {
	kind: Profession;
	/** Different practitioners at this door. */
	count: number;
	address: string;
	/** INSEE code of the district of Paris or of the commune. */
	place: string;
	lat: number;
	lon: number;
};

/** A hospital, clinic or health centre. */
export type FacilityPoint = {
	kind: FacilityKind;
	name: string;
	/** Category label of the TRE_R66 table and who runs the site, as the page shows them. */
	category: string;
	address: string;
	place: string;
	lat: number;
	lon: number;
};

/** What the page needs to know of a place of the points: its name, its department, whether it is in the Grand Paris. */
export type CarePlace = Omit<RegionPlace, "code">;

export type CarePoint = SpecialistPoint | FacilityPoint;

export type GatheredPoints = {
	points: CarePoint[];
	unplaced: {
		/** Activities the address base did not find, each person counted once per address. */
		practices: number;
		facilities: Facility[];
	};
};

/** The kinds of points, in the order the map lists them in a district or a commune. */
export const KIND_ORDER: readonly CarePoint["kind"][] = ["hospital", "clinic", "health-centre", "dentist", "optician", "audiologist"];

/** Who runs a site, in the words written after its category. */
const SECTOR_WORDS: Readonly<Record<Sector, string>> = {
	public: "public",
	"non-profit": "privé à but non lucratif",
	commercial: "privé",
};

/** The category of a site as the page shows it: "Centre hospitalier, public", or the category alone when no one knows who runs it. */
function categoryOf(facility: Facility): string
{
	const label = FACILITY_CATEGORIES[facility.category]?.label ?? facility.category;

	return facility.sector === null ? label : `${label}, ${SECTOR_WORDS[facility.sector]}`;
}

// Five decimals keep the door (about a metre) and drop digits that only weigh on the file.
function rounded(value: number): number
{
	return Math.round(value * 1e5) / 1e5;
}

function placeOf(citycode: string): RegionPlace
{
	const place = regionPlace(citycode);
	if (place === null)
	{
		throw new Error(`Care points are for the districts of Paris and the communes of Île-de-France, not for ${citycode}`);
	}

	return place;
}

function located(position: Position): { lat: number; lon: number }
{
	return { lat: rounded(position.lat), lon: rounded(position.lon) };
}

function compare(a: CarePoint, b: CarePoint): number
{
	return a.place.localeCompare(b.place)
		|| KIND_ORDER.indexOf(a.kind) - KIND_ORDER.indexOf(b.kind)
		|| a.address.localeCompare(b.address, "fr", { numeric: true })
		|| ("name" in a ? a.name : "").localeCompare("name" in b ? b.name : "", "fr")
		|| a.lat - b.lat
		|| a.lon - b.lon;
}

/**
 * The points of the map from the directory lines and the geocoder answer (places by
 * address key). Practitioners of one profession whom the address base puts at the same
 * number make one point; a site keeps its own FINESS+ position and falls back on the
 * geocoder. RPPS numbers only serve to count people and are not in the result.
 */
export function gatherPoints(input: {
	practices: readonly Practice[];
	facilities: readonly Facility[];
	places: ReadonlyMap<string, Place>;
}): GatheredPoints
{
	const doors = new Map<string, { kind: Profession; place: Place; code: string; people: Set<string> }>();
	const lost = new Set<string>();
	for (const practice of input.practices)
	{
		const { code } = placeOf(practice.citycode);
		const key = addressKey(practice.street, practice.citycode);
		const place = input.places.get(key);
		if (!place)
		{
			lost.add(JSON.stringify([practice.profession, practice.person, key]));
			continue;
		}

		const door = `${practice.profession} ${place.id}`;
		const found = doors.get(door) ?? { kind: practice.profession, place, code, people: new Set<string>() };
		found.people.add(practice.person);
		doors.set(door, found);
	}

	const points: CarePoint[] = [...doors.values()].map((door) => ({
		kind: door.kind,
		count: door.people.size,
		address: door.place.label,
		place: door.code,
		...located(door.place.position),
	}));

	const facilities: Facility[] = [];
	for (const facility of input.facilities)
	{
		const town = placeOf(facility.citycode);
		const place = input.places.get(addressKey(facility.street, facility.citycode));
		const position = facility.position ?? place?.position;
		if (!position)
		{
			facilities.push(facility);
			continue;
		}

		points.push({
			kind: facility.kind,
			name: facility.name,
			category: categoryOf(facility),
			address: place?.label ?? `${facility.street}, ${facility.postcode} ${town.department === "75" ? "Paris" : town.name}`,
			place: town.code,
			...located(position),
		});
	}

	return { points: points.sort(compare), unplaced: { practices: lost.size, facilities } };
}

/** The places of the points, each once, by INSEE code, for the page to name and sort them. */
export function placesOf(points: readonly CarePoint[]): Record<string, CarePlace>
{
	const places: Record<string, CarePlace> = {};
	for (const point of points)
	{
		const { name, department, grandParis } = placeOf(point.place);
		places[point.place] = { name, department, grandParis };
	}

	return places;
}
