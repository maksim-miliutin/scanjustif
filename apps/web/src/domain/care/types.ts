/** Practitioners shown on the care map, by their RPPS profession. */
export type Profession = "dentist" | "optician" | "audiologist";

/** Sites shown on the care map, by their FINESS category. */
export type FacilityKind = "hospital" | "health-centre";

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
	/** INSEE code of the Paris district, 75101 to 75120. */
	citycode: string;
};

/** One site of a hospital, clinic or health centre. Its name is that of an organisation. */
export type Facility = {
	finess: string;
	name: string;
	/** FINESS category code (table TRE_R66). */
	category: string;
	kind: FacilityKind;
	street: string;
	postcode: string;
	citycode: string;
	/** Where FINESS+ places the site, or null when it could not place it well enough. */
	position: Position | null;
};
