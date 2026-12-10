import { parseCareFile } from "../src/domain/care/file.ts";
import { type Fetch, sleep, type Wait } from "./care-net.ts";

// This file takes nothing from node_modules: the job that runs it after the publication has not installed them.

/** The first bytes of a PMTiles archive. */
const MAGIC = "PMTiles";

/** How many bytes the check asks of the archive: its header is 127. */
const PROBE_LENGTH = 100;

/** What the check calls itself: a service in front of the site can tell it from a browser, and the log of the site shows what asked. */
const AGENT = "scanjustif-deploy-check";

/** The headers that say who answered: the host of the site, or a service that stands in front of it. */
const ANSWERERS = ["server", "cf-mitigated", "cf-ray", "x-github-request-id"] as const;

/** A value of those headers is cut at this length: it is the text of another machine, written in our log. */
const LONGEST_VALUE = 60;

/** Who answered, for the message about an answer that is not the expected one: " (server: cloudflare, cf-mitigated: challenge)", or nothing. */
function answeredBy(response: Response): string
{
	const said = ANSWERERS.flatMap((name) =>
	{
		const value = response.headers.get(name);

		// Two colons are dropped: a line of the log that starts with them is a command for the workflow.
		return value === null ? [] : [`${name}: ${value.replace(/[^\x20-\x7e]/gu, "").replaceAll("::", "").slice(0, LONGEST_VALUE)}`];
	});

	return said.length === 0 ? "" : ` (${said.join(", ")})`;
}

/** What Cloudflare answers to a visitor it takes for a machine, whatever the file asked for is. */
const CHALLENGE = "cf-mitigated: challenge";

async function pointsFile(fetcher: Fetch, base: URL): Promise<string>
{
	const response = await fetcher(new URL("care/care-points.json", base).href, { headers: { "user-agent": AGENT } });
	if (response.status !== 200)
	{
		await response.body?.cancel();
		throw new Error(`care/care-points.json answers ${response.status}${answeredBy(response)}`);
	}

	const file = parseCareFile(await response.json());
	if (file.points.length === 0)
	{
		throw new Error("care/care-points.json has no point");
	}

	return `care/care-points.json: ${file.points.length} points, FINESS+ ${file.sources.finess}, RPPS ${file.sources.rpps}`;
}

// The map reads the archive by ranges of bytes: a host that sends the whole file, or no file, leaves the map without its background.
async function archiveRanges(fetcher: Fetch, base: URL): Promise<string>
{
	const response = await fetcher(new URL("care/region.pmtiles", base).href, { headers: { range: `bytes=0-${PROBE_LENGTH - 1}`, "user-agent": AGENT } });
	if (response.status !== 206)
	{
		await response.body?.cancel();
		// Only a whole file sent for a range says that the host does not serve ranges: a refusal or a missing file says nothing of them.
		const cause = response.status === 200 ? ": the host does not serve ranges" : "";
		throw new Error(`care/region.pmtiles answers ${response.status}${answeredBy(response)} to a request of ${PROBE_LENGTH} bytes, 206 was expected${cause}`);
	}

	const range = /^bytes 0-(\d+)\/(\d+)$/.exec(response.headers.get("content-range") ?? "");
	if (!range || Number(range[1]) !== PROBE_LENGTH - 1)
	{
		throw new Error(`care/region.pmtiles answers with the range "${response.headers.get("content-range")}"`);
	}

	const bytes = new Uint8Array(await response.arrayBuffer());
	if (bytes.length !== PROBE_LENGTH || new TextDecoder("utf-8").decode(bytes.subarray(0, MAGIC.length)) !== MAGIC)
	{
		throw new Error(`care/region.pmtiles does not start like an archive of PMTiles (${bytes.length} bytes)`);
	}

	return `care/region.pmtiles: 206 for ${PROBE_LENGTH} bytes, ${(Number(range[2]) / 1e6).toFixed(1)} MB in all`;
}

export type LiveOptions = { fetch?: Fetch; wait?: Wait; tries?: number; pause?: number };

/**
 * Asks the published site for the two files of the map, the way the page does: the points
 * as a whole, the archive by a range of bytes. The first answers can be the old site's while
 * the new one reaches the servers, so a failing check is made again after a pause.
 * Returns what was found; throws with what failed on the last try.
 */
export async function checkLive(site: string, options: LiveOptions = {}): Promise<string[]>
{
	const { fetch: fetcher = globalThis.fetch, wait = sleep, tries = 6, pause = 15_000 } = options;
	const base = new URL(site.endsWith("/") ? site : `${site}/`);
	let problems: string[] = [];
	for (let attempt = 1; attempt <= tries; attempt++)
	{
		const found: string[] = [];
		problems = [];
		for (const check of [pointsFile, archiveRanges])
		{
			try
			{
				found.push(await check(fetcher, base));
			}
			catch (error)
			{
				problems.push(error instanceof Error ? error.message : String(error));
			}
		}

		if (problems.length === 0)
		{
			return found;
		}

		if (attempt < tries)
		{
			await wait(pause);
		}
	}

	const challenged = problems.some((problem) => problem.includes(CHALLENGE));
	const hint = `The host answers with a challenge of Cloudflare: it takes this check for automated traffic and refuses it, whatever the files are. Ask from another computer: curl.exe -s -D - -o NUL -r 0-99 ${new URL("care/region.pmtiles", base).href}`;

	throw new Error(`The published site does not serve the map files:\n- ${problems.join("\n- ")}${challenged ? `\n${hint}` : ""}`);
}
