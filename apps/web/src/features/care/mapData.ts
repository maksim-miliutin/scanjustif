import type { CarePoint } from "../../domain/care/points.ts";
import { pointTitle } from "./text.ts";

type Kind = CarePoint["kind"];

/** One address on the map. The title says how many practitioners are there, or names the site. */
export type CareFeature = {
	type: "Feature";
	geometry: { type: "Point"; coordinates: [number, number] };
	properties: { kind: Kind; title: string; address: string; category: string; count: number };
};

export type CareFeatures = { type: "FeatureCollection"; features: CareFeature[] };

/** The points as the map reads them: longitude first, in the order of the file. */
export function careFeatures(points: readonly CarePoint[]): CareFeatures
{
	return {
		type: "FeatureCollection",
		features: points.map((point) => (
			{
				type: "Feature",
				geometry: { type: "Point", coordinates: [point.lon, point.lat] },
				properties: {
					kind: point.kind,
					title: pointTitle(point),
					address: point.address,
					category: "category" in point ? point.category : "",
					count: "count" in point ? point.count : 1,
				},
			}
		)),
	};
}

/** A colour for each kind, from the palette of Okabe and Ito that stays apart for colour-blind eyes. */
export const KIND_COLORS: Record<Kind, string> = {
	dentist: "#0072B2",
	optician: "#E69F00",
	audiologist: "#CC79A7",
	hospital: "#D55E00",
	clinic: "#56B4E9",
	"health-centre": "#009E73",
};

/** The sheet the points lie on, and the line round each of them. */
export const PAPER_COLOR = "#eef1f5";
export const OUTLINE_COLOR = "#13294b";
