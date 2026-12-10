/** A rectangle on the map, in degrees. */
export type Box = { west: number; south: number; east: number; north: number };

/**
 * The frame of Paris: the twenty districts with a margin, the frame that location maps of
 * the city use. The map opens on it; the tiles are cut to the frame of the region (region.ts).
 */
export const PARIS_BOX: Box = { west: 2.2125, south: 48.8, east: 2.475, north: 48.9125 };

/** The smallest box that holds every point, or null for no point. */
export function boxOf(points: readonly { lat: number; lon: number }[]): Box | null
{
	if (points.length === 0)
	{
		return null;
	}

	const lons = points.map((point) => point.lon);
	const lats = points.map((point) => point.lat);

	return { west: Math.min(...lons), south: Math.min(...lats), east: Math.max(...lons), north: Math.max(...lats) };
}
