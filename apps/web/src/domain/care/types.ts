/** Practitioners shown on the care map, by their RPPS profession. */
export type Profession = "dentist" | "optician" | "audiologist";

/**
 * Sites shown on the care map: a hospital or a clinic by the legal status of the entity
 * that runs it, a health centre by its FINESS category.
 */
export type FacilityKind = "hospital" | "clinic" | "health-centre";

/** Who runs a site, from its legal status: the State or a public body, a body that makes no profit, a company. */
export type Sector = "public" | "non-profit" | "commercial";

/** WGS 84, in degrees. */
export type Position = {
	lat: number;
	lon: number;
};

/** One activity of a practitioner, cut down to what the map needs: no name, no firm, no phone. */
export type Practice = {
	/** RPPS number, only to count a practitioner once at an address. It never reaches the page. */
	person: string;
	profession: Profession;
	/** Number, index, way, as written in the directory. */
	street: string;
	postcode: string;
	/** INSEE code of the district of Paris (75101 to 75120) or of the commune of Île-de-France. */
	citycode: string;
};

/** One site of a hospital, clinic or health centre. Its name is that of an organisation. */
export type Facility = {
	finess: string;
	name: string;
	/** FINESS category code (table TRE_R66). */
	category: string;
	kind: FacilityKind;
	/** Null for a health centre whose legal status is not known: it stays a health centre. */
	sector: Sector | null;
	street: string;
	postcode: string;
	citycode: string;
	/** Where FINESS+ places the site, or null when it could not place it well enough. */
	position: Position | null;
};

/**
 * A hospital or a clinic whose legal status is not known, so that it cannot be told
 * which of the two it is: it stays off the map, and the publication counts it.
 */
export type UnsortedSite = Omit<Facility, "kind" | "sector"> & {
	kind: "unsorted";
	/** The legal status as FINESS+ gave it, maybe empty. */
	status: string;
};
