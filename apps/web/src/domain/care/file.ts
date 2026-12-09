import { type CarePoint, KIND_ORDER } from "./points.ts";

/**
 * The file the publication writes for the page, care-points.json: where the extracts
 * come from, and the points of the map. The page does not trust it: what it cannot read
 * stops it, and what it does not show is dropped.
 */
export type CareFile = {
	/** Month of the FINESS+ snapshot and day of the RPPS extract, as written by the build. */
	sources: { finess: string; rpps: string };
	points: CarePoint[];
};

const DATE = /^\d{4}-\d{2}(-\d{2})?$/;

function record(value: unknown): Record<string, unknown> | null
{
	return typeof value === "object" && value !== null && !Array.isArray(value) ? (value as Record<string, unknown>) : null;
}

function finite(value: unknown): value is number
{
	return typeof value === "number" && Number.isFinite(value);
}

function filled(value: unknown): value is string
{
	return typeof value === "string" && value.trim() !== "";
}

// Only the fields the page shows are copied: a name that came along by mistake stops here.
function readPoint(value: unknown): CarePoint | null
{
	const found = record(value);
	const kind = KIND_ORDER.find((each) => each === found?.["kind"]);
	if (!found || kind === undefined)
	{
		return null;
	}

	const { address, district, lat, lon } = found;
	if (!filled(address) || !finite(district) || !Number.isInteger(district) || district < 1 || district > 20 || !finite(lat) || !finite(lon))
	{
		return null;
	}

	if (kind === "hospital" || kind === "clinic" || kind === "health-centre")
	{
		const { name, category } = found;

		return filled(name) && filled(category) ? { kind, name, category, address, district, lat, lon } : null;
	}

	const { count } = found;

	return finite(count) && Number.isInteger(count) && count >= 1 ? { kind, count, address, district, lat, lon } : null;
}

/** The points file as the page received it, or an error that says what is wrong with it. */
export function parseCareFile(value: unknown): CareFile
{
	const file = record(value);
	if (!file || !Array.isArray(file["points"]))
	{
		throw new Error("Care points file: it has no list of points");
	}

	const sources = record(file["sources"]);
	const { finess, rpps } = sources ?? {};
	if (typeof finess !== "string" || typeof rpps !== "string" || !DATE.test(finess) || !DATE.test(rpps))
	{
		throw new Error("Care points file: its sources are not dates");
	}

	const points = (file["points"] as unknown[]).map((each, index) =>
	{
		const point = readPoint(each);
		if (point === null)
		{
			throw new Error(`Care points file: point ${index} cannot be read`);
		}

		return point;
	});

	return { sources: { finess, rpps }, points };
}
