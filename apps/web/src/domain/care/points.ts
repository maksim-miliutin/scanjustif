import { parisDistrict } from "./address.ts";
import { FACILITY_CATEGORIES } from "./finess.ts";
import { addressKey, type Place } from "./geocode.ts";
import type { Facility, FacilityKind, Position, Practice, Profession, Sector } from "./types.ts";

/** A door where practitioners of one profession work: how many, never who. */
export type SpecialistPoint = {
	kind: Profession;
	/** Different practitioners at this door. */
	count: number;
	address: string;
	district: number;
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
	district: number;
	lat: number;
	lon: number;
};

export type CarePoint = SpecialistPoint | FacilityPoint;

export type GatheredPoints = {
	points: CarePoint[];
	unplaced: {
		/** Activities the address base did not find, each person counted once per address. */
		practices: number;
		facilities: Facility[];
	};
};

/** The kinds of points, in the order the map lists them in a district. */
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

function districtOf(citycode: string): number
{
	const district = parisDistrict(citycode);
	if (district === null)
	{
		throw new Error(`Care points are for Paris, not for ${citycode}`);
	}

	return district;
}

function located(position: Position): { lat: number; lon: number }
{
	return { lat: rounded(position.lat), lon: rounded(position.lon) };
}

function compare(a: CarePoint, b: CarePoint): number
{
	return a.district - b.district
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
	const doors = new Map<string, { kind: Profession; place: Place; district: number; people: Set<string> }>();
	const lost = new Set<string>();
	for (const practice of input.practices)
	{
		const district = districtOf(practice.citycode);
		const key = addressKey(practice.street, practice.citycode);
		const place = input.places.get(key);
		if (!place)
		{
			lost.add(JSON.stringify([practice.profession, practice.person, key]));
			continue;
		}

		const door = `${practice.profession} ${place.id}`;
		const found = doors.get(door) ?? { kind: practice.profession, place, district, people: new Set<string>() };
		found.people.add(practice.person);
		doors.set(door, found);
	}

	const points: CarePoint[] = [...doors.values()].map((door) => ({
		kind: door.kind,
		count: door.people.size,
		address: door.place.label,
		district: door.district,
		...located(door.place.position),
	}));

	const facilities: Facility[] = [];
	for (const facility of input.facilities)
	{
		const district = districtOf(facility.citycode);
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
			address: place?.label ?? `${facility.street}, ${facility.postcode} Paris`,
			district,
			...located(position),
		});
	}

	return { points: points.sort(compare), unplaced: { practices: lost.size, facilities } };
}
