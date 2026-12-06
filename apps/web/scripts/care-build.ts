import { createReadStream } from "node:fs";
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { createInterface } from "node:readline";

import { parisDistrict } from "../src/domain/care/address.ts";
import { readFinessLine } from "../src/domain/care/finess.ts";
import { type Address, geocodingRequest } from "../src/domain/care/geocode.ts";
import { type RppsColumns, readRppsHeader, readRppsLine } from "../src/domain/care/rpps.ts";
import type { Facility, Practice } from "../src/domain/care/types.ts";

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

/** Reads the FINESS+ sites, one per line, cut from the monthly file beforehand. */
export async function readFacilities(lines: Lines): Promise<Facility[]>
{
	let number = 0;
	const facilities: Facility[] = [];

	for await (const line of lines)
	{
		number++;
		if (line.trim() === "")
		{
			continue;
		}

		const found = atLine("FINESS", number, () => readFinessLine(line));
		if (found)
		{
			facilities.push(found);
		}
	}

	return facilities;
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
	/** Lines of the RPPS extract, header excluded. */
	rppsLines: number;
};

export async function readSources(files: SourceFiles): Promise<Sources>
{
	const { practices, lines } = await readPractices(linesOf(files.rpps));
	const facilities = await readFacilities(linesOf(files.finess));

	return { practices, facilities, rppsLines: lines };
}

function twoDigits(district: number): string
{
	return String(district).padStart(2, "0");
}

/** Name of the file to send to the geocoder for a district. */
export function requestName(district: number): string
{
	return `request-${twoDigits(district)}.csv`;
}

/** Name of the file the geocoder's answer is saved under for a district. */
export function answerName(district: number): string
{
	return `answer-${twoDigits(district)}.csv`;
}

/**
 * The CSV to send to the geocoder for each district that has an address, by district. One
 * request per district keeps each file small, and a failed one can be sent again alone.
 */
export function requestsByDistrict(practices: readonly Practice[], facilities: readonly Facility[]): Map<number, string>
{
	const byDistrict = new Map<number, Address[]>();
	for (const address of [...practices, ...facilities])
	{
		const district = parisDistrict(address.citycode);
		if (district === null)
		{
			throw new Error(`Care addresses are for Paris, not for ${address.citycode}`);
		}

		const all = byDistrict.get(district) ?? [];
		all.push(address);
		byDistrict.set(district, all);
	}

	return new Map([...byDistrict]
		.sort(([a], [b]) => a - b)
		.map(([district, addresses]) => [district, geocodingRequest(addresses)]));
}

/** Writes the geocoding requests into the work folder and returns their names. */
export async function writeRequests(files: SourceFiles & { work: string }): Promise<string[]>
{
	const { practices, facilities } = await readSources(files);
	const requests = requestsByDistrict(practices, facilities);

	await mkdir(files.work, { recursive: true });
	const names: string[] = [];
	for (const [district, csv] of requests)
	{
		await writeFile(join(files.work, requestName(district)), csv);
		names.push(requestName(district));
	}

	return names;
}
