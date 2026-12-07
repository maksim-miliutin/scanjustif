import type { ExpressionSpecification, StyleSpecification } from "maplibre-gl";

import { KIND_COLORS, OUTLINE_COLOR, PAPER_COLOR } from "./mapData.ts";

/** The kinds that are a site rather than practitioners: larger, and drawn over the others. */
const SITES: ExpressionSpecification = ["match", ["get", "kind"], ["hospital", "health-centre"], true, false];

/**
 * The style of the map: a sheet of paper and the care points, which the page gives as
 * data. It names no tile, font or icon, so that nothing is fetched to draw it. A circle
 * grows with the number of practitioners at its address, from 1, to 2 or 3, to 4 or more.
 */
export function careStyle(): StyleSpecification
{
	return {
		version: 8,
		sources: { care: { type: "geojson", data: { type: "FeatureCollection", features: [] } } },
		layers: [
			{ id: "paper", type: "background", paint: { "background-color": PAPER_COLOR } },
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
