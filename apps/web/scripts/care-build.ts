import { createReadStream } from "node:fs";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { createInterface } from "node:readline";

import { readFinessLine } from "../src/domain/care/finess.ts";
import { readCsv } from "../src/domain/care/csv.ts";
import { type Address, geocodingRequest, type Place, readGeocoded } from "../src/domain/care/geocode.ts";
import { type CarePoint, gatherPoints, KIND_ORDER, placesOf } from "../src/domain/care/points.ts";
import { regionPlace } from "../src/domain/care/place.ts";
import { type RppsColumns, readRppsHeader, readRppsLine } from "../src/domain/care/rpps.ts";
import type { Facility, Practice, UnsortedSite } from "../src/domain/care/types.ts";

/**
 * Prepares the points of the care map from the two directories and the geocoder. Run by
 * scripts/care-points.ts when the site is published, never by the page: the files here
 * are the real directories, which are not in the repository.
 */

type Lines = AsyncIterable<string> | Iterable<string>;

/** The lines of a text file, whatever its line ends. A file that is not there is an error. */
export async function* linesOf(path: string): AsyncGenerator<string>
{
	const input = createReadStream(path, { encoding: "utf8" });
	yield* createInterface({ input, crlfDelay: Infinity });
}

// Puts the number of the line in front of the error of a line, to find it in a file of millions.
function atLine<T>(source: string, number: number, read: () => T): T
{
	try
	{
		return read();
	}
	catch (error)
	{
		throw new Error(`${source} line ${number}: ${error instanceof Error ? error.message : String(error)}`);
	}
}

/** The activities kept from the RPPS extract, and how many lines it had after its header. */
export type RppsRead = {
	practices: Practice[];
	lines: number;
};

/** Reads the RPPS extract: a header line, then one activity per line. */
export async function readPractices(lines: Lines): Promise<RppsRead>
{
	let columns: RppsColumns | null = null;
	let number = 0;
	let count = 0;
	const practices: Practice[] = [];

	for await (const line of lines)
	{
		number++;
		if (columns === null)
		{
			columns = readRppsHeader(line);
			continue;
		}
		if (line.trim() === "")
		{
			continue;
		}

		count++;
		const found = atLine("RPPS", number, () => readRppsLine(line, columns!));
		if (found)
		{
			practices.push(found);
		}
	}

	if (columns === null)
	{
		throw new Error("RPPS file is empty");
	}

	return { practices, lines: count };
}

/** The FINESS+ sites on the map, and the hospitals and clinics that could not be told apart. */
export type FinessSites = { facilities: Facility[]; unsorted: UnsortedSite[] };

/** Reads the FINESS+ sites, one per line, cut from the monthly file beforehand. */
export async function readFacilities(lines: Lines): Promise<FinessSites>
{
	let number = 0;
	const facilities: Facility[] = [];
	const unsorted: UnsortedSite[] = [];

	for await (const line of lines)
	{
		number++;
		if (line.trim() === "")
		{
			continue;
		}

		const found = atLine("FINESS", number, () => readFinessLine(line));
		if (found?.kind === "unsorted")
		{
			unsorted.push(found);
		}
		else if (found)
		{
			facilities.push(found);
		}
	}

	return { facilities, unsorted };
}

/** Where the two directories are. */
export type SourceFiles = {
	rpps: string;
	finess: string;
};

/** What both directories give. */
export type Sources = {
	practices: Practice[];
	facilities: Facility[];
	unsorted: UnsortedSite[];
	/** Lines of the RPPS extract, header excluded. */
	rppsLines: number;
};

export async function readSources(files: SourceFiles): Promise<Sources>
{
	const { practices, lines } = await readPractices(linesOf(files.rpps));
	const { facilities, unsorted } = await readFacilities(linesOf(files.finess));

	return { practices, facilities, unsorted, rppsLines: lines };
}

/** Name of the file to send to the geocoder for a department, by its number. */
export function requestName(department: string): string
{
	return `request-${department}.csv`;
}

/** Name of the file the geocoder's answer is saved under for a department. */
export function answerName(department: string): string
{
	return `answer-${department}.csv`;
}

/**
 * The CSV to send to the geocoder for each department that has an address, by the number
 * of the department. One request per department keeps each file well under the limits of
 * the service, and a failed one can be sent again alone.
 */
export function requestsByDepartment(practices: readonly Practice[], facilities: readonly Facility[]): Map<string, string>
{
	const byDepartment = new Map<string, Address[]>();
	for (const address of [...practices, ...facilities])
	{
		const place = regionPlace(address.citycode);
		if (place === null)
		{
			throw new Error(`Care addresses are for Île-de-France, not for ${address.citycode}`);
		}

		const all = byDepartment.get(place.department) ?? [];
		all.push(address);
		byDepartment.set(place.department, all);
	}

	return new Map([...byDepartment]
		.sort(([a], [b]) => a.localeCompare(b))
		.map(([department, addresses]) => [department, geocodingRequest(addresses)]));
}

/** Writes the geocoding requests into the work folder and returns their names. */
export async function writeRequests(files: SourceFiles & { work: string }): Promise<string[]>
{
	const { practices, facilities } = await readSources(files);
	const requests = requestsByDepartment(practices, facilities);

	await mkdir(files.work, { recursive: true });
	const names: string[] = [];
	for (const [department, csv] of requests)
	{
		await writeFile(join(files.work, requestName(department)), csv);
		names.push(requestName(department));
	}

	return names;
}

/** Where everything is, and the dates of the two extracts (the month of FINESS+, the day of RPPS). */
export type BuildFiles = SourceFiles & {
	work: string;
	out: string;
	finessDate: string;
	rppsDate: string;
};

/** What a build found, for the log of the publication. Never published. */
export type CareReport = {
	sources: { finess: string; rpps: string };
	read: { rppsLines: number; practices: number; facilities: number };
	addresses: { sent: number; placed: number };
	points: { total: number; byKind: Record<CarePoint["kind"], number> };
	unplaced: {
		practices: number;
		facilities: { finess: string; name: string; street: string; postcode: string }[];
	};
	/** Hospitals and clinics left off because their legal status says neither. */
	unsorted: { finess: string; name: string; status: string }[];
};

/** Below this share of the addresses found, the geocoder's answers are taken for broken. */
const MIN_PLACED_SHARE = 0.5;

/** Above this share of hospitals and clinics without a known legal status, FINESS+ or its filter is taken for changed. */
const MAX_UNSORTED_SHARE = 0.05;

const DATE = /^\d{4}-\d{2}(-\d{2})?$/;

async function readAnswer(work: string, department: string): Promise<string>
{
	try
	{
		return await readFile(join(work, answerName(department)), "utf8");
	}
	catch (error)
	{
		if (error instanceof Error && "code" in error && error.code === "ENOENT")
		{
			throw new Error(`${answerName(department)} is missing: send ${requestName(department)} to the geocoder and save its answer there`);
		}

		throw error;
	}
}

function rowsOf(csv: string): number
{
	return Math.max(0, readCsv(csv).length - 1);
}

/**
 * Builds care-points.json and care-report.json in the output folder from the two
 * directories and the geocoder's answers (answer-NN.csv in the work folder, one per
 * request-NN.csv, NN the number of a department). Stops, and writes nothing, on a missing or short answer, on answers
 * that found too few addresses, and when a kind of point would be missing from the map.
 */
export async function buildCarePoints(files: BuildFiles): Promise<CareReport>
{
	const dates: [string, string][] = [["--finess-date", files.finessDate], ["--rpps-date", files.rppsDate]];
	for (const [option, date] of dates)
	{
		if (!DATE.test(date))
		{
			throw new Error(`${option} must be a date like 2026-12 or 2026-12-05, not "${date}"`);
		}
	}

	const { practices, facilities, unsorted, rppsLines } = await readSources(files);
	const sorted = facilities.filter((facility) => facility.kind !== "health-centre").length;
	if (unsorted.length > MAX_UNSORTED_SHARE * (sorted + unsorted.length))
	{
		const statuses = [...new Set(unsorted.map((site) => JSON.stringify(site.status)))].join(", ");
		throw new Error(`${unsorted.length} of ${sorted + unsorted.length} hospitals and clinics have no known legal status (${statuses}): the filter of FINESS+ may no longer copy it`);
	}

	const places = new Map<string, Place>();
	let sent = 0;
	for (const [department, request] of requestsByDepartment(practices, facilities))
	{
		const answer = await readAnswer(files.work, department);
		if (rowsOf(answer) !== rowsOf(request))
		{
			throw new Error(`${answerName(department)} has ${rowsOf(answer)} rows, ${requestName(department)} has ${rowsOf(request)}`);
		}

		sent += rowsOf(request);
		for (const [key, place] of readGeocoded(answer))
		{
			places.set(key, place);
		}
	}

	if (sent > 0 && places.size / sent < MIN_PLACED_SHARE)
	{
		throw new Error(`The geocoder found only ${places.size} of ${sent} addresses, its answers are not used`);
	}

	const { points, unplaced } = gatherPoints({ practices, facilities, places });
	const byKind = Object.fromEntries(KIND_ORDER.map((kind) => [kind, 0])) as Record<CarePoint["kind"], number>;
	for (const point of points)
	{
		byKind[point.kind]++;
	}
	for (const kind of KIND_ORDER)
	{
		if (byKind[kind] === 0)
		{
			throw new Error(`No point for ${kind}: the map would be published without them`);
		}
	}

	const report: CareReport = {
		sources: { finess: files.finessDate, rpps: files.rppsDate },
		read: { rppsLines, practices: practices.length, facilities: facilities.length },
		addresses: { sent, placed: places.size },
		points: { total: points.length, byKind },
		unplaced: {
			practices: unplaced.practices,
			facilities: unplaced.facilities.map(({ finess, name, street, postcode }) => ({ finess, name, street, postcode })),
		},
		unsorted: unsorted.map(({ finess, name, status }) => ({ finess, name, status })),
	};

	await mkdir(files.out, { recursive: true });
	await writeFile(join(files.out, "care-points.json"), JSON.stringify({ sources: report.sources, places: placesOf(points), points }) + "\n");
	await writeFile(join(files.out, "care-report.json"), JSON.stringify(report, null, "\t") + "\n");

	return report;
}
