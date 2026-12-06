import type { CarePoint } from "./points.ts";

/** What the person asked for: a kind of point and a district, or null for any. */
export type CareFilter = {
	kind: CarePoint["kind"] | null;
	district: number | null;
};

/** The points that answer the filter, in the order of the file. */
export function filterPoints(points: readonly CarePoint[], filter: CareFilter): CarePoint[]
{
	return points.filter((point) =>
		(filter.kind === null || point.kind === filter.kind) && (filter.district === null || point.district === filter.district));
}
