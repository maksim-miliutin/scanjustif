import { readdir, readFile, stat } from "node:fs/promises";
import { join } from "node:path";

import { parseCareFile } from "../src/domain/care/file.ts";
import { careStyle } from "../src/features/care/mapStyle.ts";
import { type ArchiveInfo, checkArchive, describeArchive } from "./care-archive.ts";

/** GitHub Pages takes a site of 1 GB at most: the check stops well before. */
export const MAX_SITE_BYTES = 900_000_000;

/** What `dist/care` holds: the two files of the publication and the fonts of the site. Nothing of the directories may stay beside them. */
const CARE_ENTRIES = new Set(["care-points.json", "region.pmtiles", "fonts"]);

/** Layers the tile of the middle of Paris must have, whatever the build: the ground and the streets. */
export const TILE_LAYERS = ["earth", "roads"] as const;

/** The layers of the basemap that the style draws. */
export function styleLayers(): string[]
{
	const names = careStyle({ tiles: "archive", glyphs: "glyphs" }).layers.flatMap((layer) => ("source-layer" in layer && typeof layer["source-layer"] === "string" ? [layer["source-layer"]] : []));

	return [...new Set(names)].sort();
}

async function sizeOf(folder: string): Promise<number>
{
	let total = 0;
	for (const entry of await readdir(folder, { withFileTypes: true }))
	{
		const path = join(folder, entry.name);
		total += entry.isDirectory() ? await sizeOf(path) : (await stat(path)).size;
	}

	return total;
}

export type SiteReport = {
	siteBytes: number;
	points: number;
	sources: { finess: string; rpps: string };
	archive: ArchiveInfo;
	notes: string[];
};

/**
 * The built site with the data of the map in `care/`, before it is published: the points
 * are read by the code of the page, the archive is checked as the map will read it, nothing
 * else is left in the folder and the whole site fits on Pages. Throws with everything that is wrong.
 */
export async function checkSite(dist: string, options: { maxZoom: number }): Promise<SiteReport>
{
	const folder = join(dist, "care");
	const problems: string[] = [];
	const entries = await readdir(folder).catch(() => [] as string[]);
	for (const name of entries.filter((each) => !CARE_ENTRIES.has(each)))
	{
		problems.push(`care/${name} must not be on the site`);
	}

	let points = 0;
	let sources = { finess: "", rpps: "" };
	try
	{
		const file = parseCareFile(JSON.parse(await readFile(join(folder, "care-points.json"), "utf8")));
		points = file.points.length;
		sources = file.sources;
		if (points === 0)
		{
			problems.push("care/care-points.json has no point");
		}
	}
	catch (error)
	{
		problems.push(`care/care-points.json: ${error instanceof Error ? error.message : String(error)}`);
	}

	let archive: ArchiveInfo | null = null;
	let notes: string[] = [];
	try
	{
		archive = await describeArchive(join(folder, "region.pmtiles"));
		const checked = checkArchive(archive, { maxZoom: options.maxZoom, tileLayers: TILE_LAYERS, styleLayers: styleLayers() });
		problems.push(...checked.problems.map((problem) => `care/region.pmtiles: ${problem}`));
		notes = checked.notes;
	}
	catch (error)
	{
		problems.push(`care/region.pmtiles: ${error instanceof Error ? error.message : String(error)}`);
	}

	const siteBytes = await sizeOf(dist);
	if (siteBytes > MAX_SITE_BYTES)
	{
		problems.push(`the site weighs ${Math.round(siteBytes / 1e6)} MB, over the ${MAX_SITE_BYTES / 1e6} MB kept for Pages`);
	}

	if (problems.length > 0 || archive === null)
	{
		throw new Error(`The site is not ready to publish:\n- ${problems.join("\n- ")}`);
	}

	return { siteBytes, points, sources, archive, notes };
}
