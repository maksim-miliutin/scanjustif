/**
 * Lowest score of the national address base (BAN) at which a place is shown.
 * FINESS+ gives coordinates only from this score on, and the map holds the geocoder to the same.
 */
export const MIN_ADDRESS_SCORE = 0.8;

/** The district (1 to 20) of a Paris INSEE code, or null for any other code, Paris as a whole (75056) included. */
export function parisDistrict(citycode: string): number | null
{
	const found = /^751(\d\d)$/.exec(citycode);
	if (!found)
	{
		return null;
	}

	const district = Number(found[1]);

	return district >= 1 && district <= 20 ? district : null;
}

// The directories write the repeat index as one letter; the geocoder reads the word.
const REPEATS: Readonly<Record<string, string>> = {
	B: "bis",
	T: "ter",
	Q: "quater",
	C: "quinquies",
};

export function repeatWord(index: string): string
{
	const letter = index.trim();

	return REPEATS[letter.toUpperCase()] ?? letter;
}

export type StreetParts = {
	number: string;
	repeat: string;
	wayType: string;
	way: string;
};

/** The street line from its parts, or "" when the way has no name: such a place cannot be found again. */
export function streetOf(parts: StreetParts): string
{
	if (parts.way.trim() === "")
	{
		return "";
	}

	return [parts.number, repeatWord(parts.repeat), parts.wayType, parts.way]
		.join(" ")
		.replace(/\s+/g, " ")
		.trim();
}
