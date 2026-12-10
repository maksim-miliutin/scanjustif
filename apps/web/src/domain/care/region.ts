import { type Box, PARIS_BOX } from "./area.ts";

/** Where the map looks: the twenty districts, the Métropole du Grand Paris, the whole region. */
export type Zone = "paris" | "grand-paris" | "ile-de-france";

/** The zones, each holding the one before. */
export const ZONES: readonly Zone[] = ["paris", "grand-paris", "ile-de-france"];

const ZONE_LABELS: Readonly<Record<Zone, string>> = {
	paris: "Paris",
	"grand-paris": "Grand Paris",
	"ile-de-france": "Île-de-France",
};

export function zoneLabel(zone: Zone): string
{
	return ZONE_LABELS[zone];
}

/** The departments of Île-de-France, in the order of their numbers. */
export const DEPARTMENTS: readonly { code: string; name: string }[] = [
	{ code: "75", name: "Paris" },
	{ code: "77", name: "Seine-et-Marne" },
	{ code: "78", name: "Yvelines" },
	{ code: "91", name: "Essonne" },
	{ code: "92", name: "Hauts-de-Seine" },
	{ code: "93", name: "Seine-Saint-Denis" },
	{ code: "94", name: "Val-de-Marne" },
	{ code: "95", name: "Val-d’Oise" },
];

/**
 * The frame of each zone, with a margin. The Grand Paris runs from Argenteuil to
 * Viry-Châtillon, from Rueil-Malmaison to Noisy-le-Grand; the region from Mantes-la-Jolie
 * to Provins, from the Oise to the Loiret. The tiles of the map are cut to the frame of
 * the region.
 */
export const ZONE_BOXES: Readonly<Record<Zone, Box>> = {
	paris: PARIS_BOX,
	"grand-paris": { west: 2.1, south: 48.64, east: 2.65, north: 49.02 },
	"ile-de-france": { west: 1.4, south: 48.09, east: 3.6, north: 49.27 },
};

/** The map starts at this zoom: the whole region fits a phone at 8. The archive of tiles must hold it. */
export const MAP_MIN_ZOOM = 8;

/** Whether a place, by its department and its membership of the Grand Paris, is in a zone. */
export function inZone(place: { department: string; grandParis: boolean }, zone: Zone): boolean
{
	switch (zone)
	{
		case "paris":
			return place.department === "75";
		case "grand-paris":
			return place.grandParis;
		case "ile-de-france":
			return true;
	}
}
