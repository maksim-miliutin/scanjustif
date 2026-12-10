import type { CareFile } from "./file.ts";
import type { CarePoint } from "./points.ts";
import { inZone, type Zone } from "./region.ts";

/** What the person asked for: a kind of point or any, a zone, and in it a district or a commune or any. */
export type CareFilter = {
	kind: CarePoint["kind"] | null;
	zone: Zone;
	/** INSEE code of a district or a commune, or null for the whole zone. */
	place: string | null;
};

/** The points that answer the filter, in the order of the file. A point whose place the file does not name is not shown. */
export function filterPoints(file: Pick<CareFile, "places" | "points">, filter: CareFilter): CarePoint[]
{
	return file.points.filter((point) =>
	{
		const place = file.places[point.place];

		return place !== undefined
			&& inZone(place, filter.zone)
			&& (filter.place === null || point.place === filter.place)
			&& (filter.kind === null || point.kind === filter.kind);
	});
}
