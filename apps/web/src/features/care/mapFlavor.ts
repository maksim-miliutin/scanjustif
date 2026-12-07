import { type Flavor, WHITE } from "@protomaps/basemaps";

import { PAPER_COLOR } from "./mapData.ts";

/** The edge of a road, and of a railway: a cool grey that lets the white of the road show. */
const EDGE_COLOR = "#c9d1dc";

/**
 * The colours of the basemap under the points: the palest flavour of Protomaps, put on the
 * paper of the page, with white roads, water in a grey blue and labels dark enough to read.
 * Nothing in it is green, orange, pink or a strong blue, which are the colours of the points.
 * The three fonts are the folders of glyphs that this site serves.
 */
export const BASEMAP_FLAVOR: Flavor = {
	...WHITE,
	background: PAPER_COLOR,
	earth: PAPER_COLOR,
	water: "#d3dbe6",
	buildings: "#e1e6ed",

	minor_service_casing: EDGE_COLOR,
	minor_casing: EDGE_COLOR,
	link_casing: EDGE_COLOR,
	major_casing_late: EDGE_COLOR,
	highway_casing_late: EDGE_COLOR,
	major_casing_early: EDGE_COLOR,
	highway_casing_early: EDGE_COLOR,
	other: "#ffffff",
	minor_service: "#ffffff",
	minor_a: "#ffffff",
	minor_b: "#ffffff",
	link: "#ffffff",
	major: "#ffffff",
	highway: "#ffffff",
	railway: "#c3ccd8",
	boundaries: "#8d99a9",

	roads_label_minor: "#566272",
	roads_label_minor_halo: "#ffffff",
	roads_label_major: "#44505f",
	roads_label_major_halo: "#ffffff",
	ocean_label: "#566272",
	subplace_label: "#4f5b6b",
	subplace_label_halo: "#ffffff",
	city_label: "#2f3a49",
	city_label_halo: "#ffffff",
	state_label: "#566272",
	state_label_halo: "#ffffff",
	country_label: "#566272",
	address_label: "#566272",
	address_label_halo: "#ffffff",

	regular: "noto-sans-regular",
	bold: "noto-sans-medium",
	italic: "noto-sans-italic",
};
