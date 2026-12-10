import { layers } from "@protomaps/basemaps";
import type { ExpressionSpecification, StyleSpecification } from "maplibre-gl";

import { KIND_COLORS, OUTLINE_COLOR } from "./mapData.ts";
import { BASEMAP_FLAVOR } from "./mapFlavor.ts";

/** Where the style finds the files that this site serves: the archive of tiles, and the folder of glyphs with its fontstack and range left to fill. */
export type MapFiles = { tiles: string; glyphs: string };

/** What the map owes to its sources, always on the screen: the licence of OpenStreetMap asks for it. */
export const ATTRIBUTION = '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors, <a href="https://protomaps.com">Protomaps</a>';

/** The layers of the basemap that draw an icon. The points are the only symbols of this map, and no sprite is served, so these stay out. */
const WITH_ICONS = new Set(["pois", "roads_oneway", "roads_shields"]);

/** The kinds that are a site rather than practitioners: larger, and drawn over the others. */
const SITES: ExpressionSpecification = ["match", ["get", "kind"], ["hospital", "clinic", "health-centre"], true, false];

/**
 * The style of the map: the basemap of Protomaps in French, which the archive of tiles
 * draws, and the care points above it, which the page gives as data. The basemap is
 * pale and holds no icon. A circle grows with the number of practitioners at its
 * address, from 1, to 2 or 3, to 4 or more.
 */
export function careStyle({ tiles, glyphs }: MapFiles): StyleSpecification
{
	return {
		version: 8,
		glyphs,
		sources: {
			basemap: { type: "vector", url: `pmtiles://${tiles}`, attribution: ATTRIBUTION },
			care: { type: "geojson", data: { type: "FeatureCollection", features: [] } },
		},
		layers: [
			...layers("basemap", BASEMAP_FLAVOR, { lang: "fr" }).filter((layer) => !WITH_ICONS.has(layer.id)),
			{
				id: "care",
				type: "circle",
				source: "care",
				layout: { "circle-sort-key": ["case", SITES, 1, 0] },
				paint: {
					"circle-color": [
						"match",
						["get", "kind"],
						"dentist",
						KIND_COLORS.dentist,
						"optician",
						KIND_COLORS.optician,
						"audiologist",
						KIND_COLORS.audiologist,
						"hospital",
						KIND_COLORS.hospital,
						"clinic",
						KIND_COLORS.clinic,
						"health-centre",
						KIND_COLORS["health-centre"],
						OUTLINE_COLOR,
					],
					"circle-radius": ["case", SITES, 11, ["step", ["get", "count"], 4, 2, 6, 4, 8]],
					"circle-stroke-color": OUTLINE_COLOR,
					"circle-stroke-width": 1.5,
				},
			},
		],
	};
}
