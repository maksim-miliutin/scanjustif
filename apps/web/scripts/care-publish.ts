import { writeFile } from "node:fs/promises";
import { parseArgs } from "node:util";

import { ZONE_BOXES } from "../src/domain/care/region.ts";
import { geocodeRequests } from "./care-geocode.ts";
import { checkLive } from "./care-live.ts";
import { resolveSources } from "./care-sources.ts";

const USAGE = `Usage, the steps of the publication of the care map (see docs/DEPLOYMENT.md):
  node scripts/care-publish.ts sources [--protomaps AAAAMMJJ]
      prints, as name=value lines, the files to download and their dates
  node scripts/care-publish.ts geocode --work DIR [--url URL]
      sends each request-NN.csv of DIR to the geocoder and saves answer-NN.csv
  node scripts/care-publish.ts bbox
      prints the box of Île-de-France as west,south,east,north, for pmtiles extract
  node scripts/care-publish.ts archive --file FILE --max-zoom N [--source-url URL --source-date DATE --log FILE]
      checks the archive of tiles, and writes what it found to the log
  node scripts/care-publish.ts site --dist DIR --max-zoom N
      checks the built site with the data of the map in care/
  node scripts/care-publish.ts live --site URL
      asks the published site for the two files of the map`;

class UsageError extends Error
{
}

function required(values: Record<string, string | boolean | undefined>, name: string): string
{
	const value = values[name];
	if (typeof value !== "string" || value === "")
	{
		throw new UsageError(`Missing --${name}`);
	}

	return value;
}

/** The last zoom of the archive: 15 is the most the Protomaps basemap holds, 12 the least that reads as a city. */
function zoomOf(values: Record<string, string | boolean | undefined>): number
{
	const zoom = Number(required(values, "max-zoom"));
	if (!Number.isInteger(zoom) || zoom < 12 || zoom > 15)
	{
		throw new UsageError("--max-zoom must be a whole number from 12 to 15");
	}

	return zoom;
}

const megabytes = (bytes: number) => `${(bytes / 1e6).toFixed(1)} MB`;

async function main(args: readonly string[]): Promise<void>
{
	const [command, ...rest] = args;
	const { values } = parseArgs({
		args: rest,
		options: {
			protomaps: { type: "string" },
			work: { type: "string" },
			url: { type: "string" },
			file: { type: "string" },
			"max-zoom": { type: "string" },
			"source-url": { type: "string" },
			"source-date": { type: "string" },
			log: { type: "string" },
			dist: { type: "string" },
			site: { type: "string" },
		},
		strict: true,
	});

	switch (command)
	{
		case "sources":
		{
			const { finess, rpps, protomaps } = await resolveSources({ requested: values.protomaps ?? "", fetch: globalThis.fetch });
			console.log([
				`finess_url=${finess.url}`, `finess_date=${finess.date}`,
				`rpps_url=${rpps.url}`, `rpps_date=${rpps.date}`,
				`protomaps_url=${protomaps.url}`, `protomaps_date=${protomaps.date}`,
			].join("\n"));

			return;
		}

		case "geocode":
		{
			const names = await geocodeRequests({ work: required(values, "work"), ...(values.url ? { url: values.url } : {}) });
			console.log(`${names.length} answers written: ${names.join(", ")}`);

			return;
		}

		case "bbox":
			const region = ZONE_BOXES["ile-de-france"];
			console.log(`${region.west},${region.south},${region.east},${region.north}`);

			return;

		case "archive":
		{
			// Loaded here: only the steps that read an archive need the libraries of the site.
			const { checkArchive, describeArchive } = await import("./care-archive.ts");
			const { styleLayers, TILE_LAYERS } = await import("./care-site.ts");
			const [file, maxZoom] = [required(values, "file"), zoomOf(values)];
			const info = await describeArchive(file);
			const { problems, notes } = checkArchive(info, { maxZoom, tileLayers: TILE_LAYERS, styleLayers: styleLayers() });
			console.log(`${megabytes(info.bytes)}, ${info.tiles} tiles, zoom ${info.minZoom} to ${info.maxZoom}, layers of the middle tile: ${info.tileLayers.join(", ")}`);
			console.log(`built from ${info.built.name ?? "?"} ${info.built.version ?? "?"}, OpenStreetMap of ${info.built.osmTime ?? "?"}`);
			for (const note of notes)
			{
				console.log(`note: ${note}`);
			}

			if (values.log)
			{
				const source = { url: values["source-url"] ?? null, date: values["source-date"] ?? null };
				await writeFile(values.log, JSON.stringify({ source, archive: info, notes, problems }, null, "\t") + "\n");
			}

			if (problems.length > 0)
			{
				throw new Error(`The archive cannot be published:\n- ${problems.join("\n- ")}`);
			}

			return;
		}

		case "site":
		{
			const { checkSite } = await import("./care-site.ts");
			const report = await checkSite(required(values, "dist"), { maxZoom: zoomOf(values) });
			console.log(`site ${megabytes(report.siteBytes)}; ${report.points} points (FINESS+ ${report.sources.finess}, RPPS ${report.sources.rpps}); archive ${megabytes(report.archive.bytes)}`);
			for (const note of report.notes)
			{
				console.log(`note: ${note}`);
			}

			return;
		}

		case "live":
			for (const line of await checkLive(required(values, "site")))
			{
				console.log(line);
			}

			return;

		default:
			throw new UsageError(command ? `Unknown command ${command}` : "No command");
	}
}

main(process.argv.slice(2)).catch((error: unknown) =>
{
	console.error(error instanceof Error ? error.message : String(error));
	if (error instanceof UsageError || (error instanceof TypeError && "code" in error && String(error.code).startsWith("ERR_PARSE_ARGS")))
	{
		console.error(USAGE);
	}
	process.exitCode = 1;
});
