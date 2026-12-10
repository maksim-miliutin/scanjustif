import { COMMUNES } from "./communes.ts";

/** A commune of Île-de-France or a district of Paris, as the map knows it. */
export type RegionPlace = {
	/** INSEE code. */
	code: string;
	/** "14e arrondissement" for a district, the name of the commune otherwise. */
	name: string;
	/** The first two digits of the code. */
	department: string;
	/** In the Métropole du Grand Paris. */
	grandParis: boolean;
};

// Built at the first look-up, not when the module loads: the page imports the types of the
// points, and the table of communes then stays out of what it downloads.
let byCode: Map<string, RegionPlace> | null = null;

/**
 * The place of an INSEE code, or null when it is not a district of Paris or a commune of
 * the region: Paris as a whole (75056), another region, or a commune that has merged
 * into another since the table was written.
 */
export function regionPlace(citycode: string): RegionPlace | null
{
	byCode ??= new Map(COMMUNES.map(([code, name, inside]) => [code, { code, name, department: code.slice(0, 2), grandParis: inside === 1 }]));

	return byCode.get(citycode) ?? null;
}
