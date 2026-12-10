import { parseArgs } from "node:util";

import { buildCarePoints, writeRequests } from "./care-build.ts";

const USAGE = `Usage:
  node scripts/care-points.ts request --rpps FILE --finess FILE --work DIR
  node scripts/care-points.ts build --rpps FILE --finess FILE --work DIR --out DIR --rpps-date AAAA-MM-JJ --finess-date AAAA-MM

request writes one request-NN.csv per department (NN: 75, 77, 78, 91 to 95) into DIR. Send each one to the geocoder
and save its answer as answer-NN.csv in the same folder, then run build.
FILE of --rpps is the RPPS extract, FILE of --finess has one FINESS+ site per line.`;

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

async function main(args: readonly string[]): Promise<void>
{
	const [command, ...rest] = args;
	if (command !== "request" && command !== "build")
	{
		throw new UsageError(command ? `Unknown command ${command}` : "No command");
	}

	const { values } = parseArgs({
		args: rest,
		options: {
			rpps: { type: "string" },
			finess: { type: "string" },
			work: { type: "string" },
			out: { type: "string" },
			"rpps-date": { type: "string" },
			"finess-date": { type: "string" },
		},
		strict: true,
	});
	const files = { rpps: required(values, "rpps"), finess: required(values, "finess"), work: required(values, "work") };

	if (command === "request")
	{
		const names = await writeRequests(files);
		console.log(`${names.length} requests written to ${files.work}: ${names.join(", ")}`);

		return;
	}

	const report = await buildCarePoints({
		...files,
		out: required(values, "out"),
		rppsDate: required(values, "rpps-date"),
		finessDate: required(values, "finess-date"),
	});
	const { byKind } = report.points;
	console.log(`${report.points.total} points (${Object.entries(byKind).map(([kind, count]) => `${count} ${kind}`).join(", ")})`);
	console.log(`${report.addresses.placed} of ${report.addresses.sent} addresses placed`);
	console.log(`left off the map: ${report.unplaced.practices} practices, ${report.unplaced.facilities.length} sites, ${report.unsorted.length} hospitals and clinics without a known legal status`);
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
