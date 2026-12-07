import { type Fetch, fetchJson, retrying, Transient, type Wait } from "./care-net.ts";

/** Where the three sources of the map are asked for what they publish today. */
export const FINESS_DATASET = "https://www.data.gouv.fr/api/1/datasets/finess-structures-1/";
export const RPPS_DATASET = "https://www.data.gouv.fr/api/1/datasets/69025e6c73d1f9b79ca3c365/";

/** The RPPS resource that holds the file of practices (ps-libreacces-personne-activite.txt). */
export const RPPS_RESOURCE = "fffda7e9-0ea2-4c35-bba0-4496f3af935d";

/** A file to download, and its date: the month (2026-10) for FINESS+, the day (2026-12-05) for the others. */
export type Extract = { url: string; date: string };

// The address goes to a shell as the value of a variable. Only a file of data.gouv is taken,
// so what the service answers cannot send the publication anywhere else.
const FILE_URL = /^https:\/\/static\.data\.gouv\.fr\/[A-Za-z0-9._/-]+$/;

const MONTHLY = /^finess-structures-mensuel-(\d{4})(0[1-9]|1[0-2])\.json\.gz$/;

function record(value: unknown): Record<string, unknown> | null
{
	return typeof value === "object" && value !== null && !Array.isArray(value) ? (value as Record<string, unknown>) : null;
}

function resourcesOf(dataset: unknown, what: string): Record<string, unknown>[]
{
	const list = record(dataset)?.["resources"];
	if (!Array.isArray(list))
	{
		throw new Error(`${what}: the answer of data.gouv has no list of resources`);
	}

	return list.flatMap((each: unknown) =>
	{
		const found = record(each);

		return found === null ? [] : [found];
	});
}

function fileUrl(resource: Record<string, unknown>, what: string): string
{
	const { url } = resource;
	if (typeof url !== "string" || !FILE_URL.test(url))
	{
		throw new Error(`${what}: the file is not at static.data.gouv.fr (${String(url)})`);
	}

	return url;
}

/** The newest monthly snapshot of FINESS+ among the resources of its dataset: finess-structures-mensuel-AAAAMM.json.gz. */
export function newestFiness(dataset: unknown): Extract
{
	let best: { month: string; resource: Record<string, unknown> } | null = null;
	for (const resource of resourcesOf(dataset, "FINESS+"))
	{
		const found = MONTHLY.exec(typeof resource["title"] === "string" ? resource["title"] : "");
		if (found && (best === null || `${found[1]}-${found[2]}` > best.month))
		{
			best = { month: `${found[1]}-${found[2]}`, resource };
		}
	}

	if (best === null)
	{
		throw new Error("FINESS+: no monthly snapshot (finess-structures-mensuel-AAAAMM.json.gz) among the resources");
	}

	return { url: fileUrl(best.resource, "FINESS+"), date: best.month };
}

/** The file of practices of RPPS, and the day it was last changed. */
export function rppsExtract(dataset: unknown): Extract
{
	const resource = resourcesOf(dataset, "RPPS").find((each) => each["id"] === RPPS_RESOURCE);
	if (resource === undefined)
	{
		throw new Error(`RPPS: the resource ${RPPS_RESOURCE} is no longer in its dataset`);
	}

	const day = /^(\d{4}-\d{2}-\d{2})T/.exec(typeof resource["last_modified"] === "string" ? resource["last_modified"] : "");
	if (!day)
	{
		throw new Error("RPPS: the resource has no date of last change");
	}

	return { url: fileUrl(resource, "RPPS"), date: day[1]! };
}

/** Protomaps keeps its daily builds for a week. */
const BUILDS_KEPT = 7;

/** The address of the planet build of a day, written AAAAMMJJ. */
export function protomapsUrl(day: string): string
{
	return `https://build.protomaps.com/${day}.pmtiles`;
}

const dayOf = (date: Date) => date.toISOString().slice(0, 10).replaceAll("-", "");

const dashed = (day: string) => `${day.slice(0, 4)}-${day.slice(4, 6)}-${day.slice(6)}`;

function isDay(value: string): boolean
{
	if (!/^\d{8}$/.test(value))
	{
		return false;
	}

	const date = new Date(`${dashed(value)}T00:00:00Z`);

	return !Number.isNaN(date.getTime()) && dayOf(date) === value;
}

/**
 * The build to cut Paris from: the one asked for, or else the newest of the last week.
 * `exists` says whether a build is there. Today's may not be made yet, so the search
 * starts from today and goes back.
 */
export async function pickProtomaps(options: { requested: string; today: Date; exists: (url: string) => Promise<boolean> }): Promise<Extract>
{
	const { requested, today, exists } = options;
	if (requested !== "")
	{
		if (!isDay(requested))
		{
			throw new Error(`The build must be a day written AAAAMMJJ, not "${requested}"`);
		}

		if (!(await exists(protomapsUrl(requested))))
		{
			throw new Error(`Protomaps has no build for ${requested}: it keeps the builds of the last week only`);
		}

		return { url: protomapsUrl(requested), date: dashed(requested) };
	}

	for (let back = 0; back < BUILDS_KEPT; back++)
	{
		const day = dayOf(new Date(today.getTime() - back * 86_400_000));
		if (await exists(protomapsUrl(day)))
		{
			return { url: protomapsUrl(day), date: dashed(day) };
		}
	}

	throw new Error(`Protomaps has no build among the last ${BUILDS_KEPT} days`);
}

/** Whether a build is published: asked with HEAD, so nothing of the 100 GB file is read. */
export function buildExists(fetcher: Fetch, wait?: Wait): (url: string) => Promise<boolean>
{
	return (url) => retrying(async () =>
	{
		let response: Response;
		try
		{
			response = await fetcher(url, { method: "HEAD" });
		}
		catch (error)
		{
			throw new Transient(`Protomaps, ${url}: no answer`, { cause: error });
		}

		if (response.ok)
		{
			return true;
		}

		if (response.status === 404 || response.status === 403)
		{
			return false;
		}

		const message = `Protomaps, ${url}: HTTP ${response.status}`;
		throw response.status === 429 || response.status >= 500 ? new Transient(message) : new Error(message);
	}, { wait });
}

/** Everything the publication downloads, as it stands today. */
export type Sources = { finess: Extract; rpps: Extract; protomaps: Extract };

export async function resolveSources(options: { requested: string; fetch: Fetch; today?: Date; wait?: Wait }): Promise<Sources>
{
	const { requested, fetch: fetcher, today = new Date(), wait } = options;
	const finess = newestFiness(await fetchJson(fetcher, FINESS_DATASET, "FINESS+ dataset", wait));
	const rpps = rppsExtract(await fetchJson(fetcher, RPPS_DATASET, "RPPS dataset", wait));
	const protomaps = await pickProtomaps({ requested, today, exists: buildExists(fetcher, wait) });

	return { finess, rpps, protomaps };
}
