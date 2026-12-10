import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import type { IncomingMessage, ServerResponse } from "node:http";
import { dirname, resolve } from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";

import { checkLive } from "../../scripts/care-live.ts";
import { CARE_FILE } from "../support/care.ts";
import { serve } from "../support/server.ts";
import { fictitiousArchive } from "../support/tiles.ts";

const ARCHIVE = fictitiousArchive();

type Site = {
	/** The folder the site is served from, as Pages serves a project: "/scanjustif". */
	folder?: string;
	/** The first requests of each file that are answered 404, while the new site reaches the servers. */
	notYet?: number;
	/** Sends the whole file to a request for a range, as a host that does not serve ranges does. */
	noRanges?: boolean;
	/** The header Content-Range to send instead of the true one. */
	contentRange?: string;
	/** The bytes to send for the archive instead of its own. */
	archive?: Uint8Array;
	points?: string;
	pointsStatus?: number;
	/** What a host in front of the site answers to every request, before any file: its status and headers. */
	refusal?: { status: number; headers: Record<string, string> };
};

/** A site as a host serves it: the points file as a whole, the archive by ranges of bytes. */
function handler({ folder = "", notYet = 0, noRanges = false, contentRange, archive = ARCHIVE, points = JSON.stringify(CARE_FILE), pointsStatus = 200, refusal }: Site = {})
{
	const seen = new Map<string, number>();

	return (request: IncomingMessage, response: ServerResponse) =>
	{
		if (refusal)
		{
			response.statusCode = refusal.status;
			for (const [name, value] of Object.entries(refusal.headers))
			{
				response.setHeader(name, value);
			}
			response.end("Just a moment...");

			return;
		}

		const path = request.url ?? "";
		const count = (seen.get(path) ?? 0) + 1;
		seen.set(path, count);
		if (count <= notYet)
		{
			response.statusCode = 404;
			response.end("not found");

			return;
		}

		if (path === `${folder}/care/care-points.json`)
		{
			response.statusCode = pointsStatus;
			response.setHeader("content-type", "application/json");
			response.end(points);
		}
		else if (path === `${folder}/care/region.pmtiles`)
		{
			const range = /^bytes=(\d+)-(\d+)$/.exec(request.headers.range ?? "");
			if (!range || noRanges)
			{
				response.statusCode = 200;
				response.end(archive);

				return;
			}

			const [from, to] = [Number(range[1]), Math.min(Number(range[2]), archive.length - 1)];
			response.statusCode = 206;
			response.setHeader("content-range", contentRange ?? `bytes ${from}-${to}/${archive.length}`);
			response.end(archive.subarray(from, to + 1));
		}
		else
		{
			response.statusCode = 404;
			response.end("not found");
		}
	};
}

const options = { wait: async () => undefined, tries: 3 };

async function against(site: Site, run: (url: string) => Promise<void>): Promise<void>
{
	const server = await serve(handler(site));
	try
	{
		await run(`${server.url}${site.folder ?? ""}`);
	}
	finally
	{
		await server.close();
	}
}

describe("checkLive", () =>
{
	it("finds the two files of the map and says what they are", async () =>
	{
		await against({}, async (url) =>
		{
			const found = await checkLive(url, options);
			assert.equal(found.length, 2);
			assert.match(found[0]!, /^care\/care-points\.json: 10 points, FINESS\+ 2026-12, RPPS 2026-12-05$/);
			assert.match(found[1]!, /^care\/region\.pmtiles: 206 for 100 bytes, 0\.0 MB in all$/);
		});
	});

	it("follows the folder a project site is served from, with or without the last slash", async () =>
	{
		await against({ folder: "/scanjustif" }, async (url) =>
		{
			assert.equal((await checkLive(`${url}/`, options)).length, 2);
			assert.equal((await checkLive(url, options)).length, 2);
		});
	});

	it("asks the archive for a range of bytes, and the points for the file", async () =>
	{
		const server = await serve(handler());
		try
		{
			await checkLive(server.url, options);
			assert.deepEqual(server.requests, ["GET /care/care-points.json", "GET /care/region.pmtiles"]);
		}
		finally
		{
			await server.close();
		}
	});

	it("says what it is on both requests, as a check of this site and not as a browser", async () =>
	{
		const agents: (string | undefined)[] = [];
		const inner = handler();
		const server = await serve((request, response) =>
		{
			agents.push(request.headers["user-agent"]);

			return inner(request, response);
		});
		try
		{
			await checkLive(server.url, options);
			assert.deepEqual(agents, ["scanjustif-deploy-check", "scanjustif-deploy-check"]);
		}
		finally
		{
			await server.close();
		}
	});

	it("tries again while the new site reaches the servers, and waits between the tries", async () =>
	{
		await against({ notYet: 2 }, async (url) =>
		{
			const pauses: number[] = [];
			const found = await checkLive(url, { tries: 3, pause: 15_000, wait: async (milliseconds) => void pauses.push(milliseconds) });
			assert.equal(found.length, 2);
			assert.deepEqual(pauses, [15_000, 15_000]);
		});
	});

	it("fails with what is wrong on the last try", async () =>
	{
		await against({ notYet: 99 }, async (url) =>
		{
			await assert.rejects(checkLive(url, options), (error: Error) =>
				/does not serve the map files/.test(error.message)
				&& /care\/care-points\.json answers 404/.test(error.message)
				&& /care\/region\.pmtiles answers 404 to a request of 100 bytes, 206 was expected/.test(error.message));
		});
	});

	it("fails on a host that sends the whole archive for a range, without reading it all", async () =>
	{
		await against({ noRanges: true }, async (url) =>
		{
			await assert.rejects(checkLive(url, options), /answers 200 to a request of 100 bytes, 206 was expected: the host does not serve ranges/);
		});
	});

	it("fails on a range that is not the one asked for, and on a file that is not an archive", async () =>
	{
		await against({ contentRange: "bytes 0-9/1000" }, async (url) =>
		{
			await assert.rejects(checkLive(url, options), /answers with the range "bytes 0-9\/1000"/);
		});
		await against({ archive: new TextEncoder().encode("<html>".padEnd(500, "x")) }, async (url) =>
		{
			await assert.rejects(checkLive(url, options), /does not start like an archive of PMTiles/);
		});
	});

	it("fails on points the page could not read, and on an error page for the points", async () =>
	{
		await against({ points: JSON.stringify({ sources: CARE_FILE.sources, places: {}, points: [] }) }, async (url) =>
		{
			await assert.rejects(checkLive(url, options), /care\/care-points\.json has no point/);
		});
		await against({ points: "<html>", pointsStatus: 200 }, async (url) =>
		{
			await assert.rejects(checkLive(url, options), /care\/care-points\.json|JSON/);
		});
		await against({ pointsStatus: 500 }, async (url) =>
		{
			await assert.rejects(checkLive(url, options), /care\/care-points\.json answers 500/);
		});
	});

	describe("when the host refuses the check", () =>
	{
		const challenge = { status: 403, headers: { server: "cloudflare", "cf-mitigated": "challenge", "cf-ray": "8a1b2c3d4e5f6789-CDG" } };

		it("says who answered, from the headers of the answer, for each of the two files", async () =>
		{
			await against({ refusal: challenge }, async (url) =>
			{
				await assert.rejects(checkLive(url, options), (error: Error) =>
					error.message.includes("- care/care-points.json answers 403 (server: cloudflare, cf-mitigated: challenge, cf-ray: 8a1b2c3d4e5f6789-CDG)")
					&& error.message.includes("- care/region.pmtiles answers 403 (server: cloudflare, cf-mitigated: challenge, cf-ray: 8a1b2c3d4e5f6789-CDG) to a request of 100 bytes, 206 was expected"));
			});
		});

		it("says, once, that a challenge is not about the files, and how to look from another computer", async () =>
		{
			await against({ refusal: challenge }, async (url) =>
			{
				await assert.rejects(checkLive(url, options), (error: Error) =>
				{
					const lines = error.message.split("\n");
					const hint = lines.filter((line) => /challenge of Cloudflare/.test(line));
					return hint.length === 1
						&& /automated traffic/.test(hint[0]!)
						&& error.message.includes(`curl.exe -s -D - -o NUL -r 0-99 ${url}/care/region.pmtiles`)
						&& lines.at(-1) === hint[0];
				});
			});
		});

		it("does not blame the ranges for a refusal or a missing file", async () =>
		{
			await against({ refusal: challenge }, async (url) =>
			{
				await assert.rejects(checkLive(url, options), (error: Error) => !/does not serve ranges/.test(error.message));
			});
			await against({ notYet: 99 }, async (url) =>
			{
				await assert.rejects(checkLive(url, options), (error: Error) => /care\/region\.pmtiles answers 404 to a request of 100 bytes, 206 was expected$/m.test(error.message) && !/does not serve ranges/.test(error.message));
			});
		});

		it("names the edge of GitHub when the refusal comes from there, and gives no hint about Cloudflare", async () =>
		{
			await against({ refusal: { status: 403, headers: { server: "GitHub.com", "x-github-request-id": "ABCD:1234:5678" } } }, async (url) =>
			{
				await assert.rejects(checkLive(url, options), (error: Error) =>
					error.message.includes("care/care-points.json answers 403 (server: GitHub.com, x-github-request-id: ABCD:1234:5678)")
					&& !/Cloudflare/.test(error.message));
			});
		});

		it("adds nothing to an answer that has none of those headers, and cuts and cleans a value that is too long", async () =>
		{
			await against({ notYet: 99 }, async (url) =>
			{
				await assert.rejects(checkLive(url, options), (error: Error) => /care\/care-points\.json answers 404\n/.test(error.message) && !/\(server/.test(error.message));
			});
			await against({ refusal: { status: 403, headers: { server: "caf\u00e9\u00ff-edge" } } }, async (url) =>
			{
				await assert.rejects(checkLive(url, options), (error: Error) => error.message.includes("care/care-points.json answers 403 (server: caf-edge)"));
			});
			// A header is the host's text in our log: a line that starts with two colons would be read as a command of the workflow.
			await against({ refusal: { status: 403, headers: { server: `::set-env::${"x".repeat(200)}` } } }, async (url) =>
			{
				await assert.rejects(checkLive(url, options), (error: Error) =>
				{
					const line = error.message.split("\n").find((each) => each.startsWith("- care/care-points.json"))!;
					return line.length < 140 && !line.includes("::") && line.includes("(server: set-envxxx");
				});
			});
		});
	});

	it("says what failed even when only one of the two files does", async () =>
	{
		await against({ noRanges: true }, async (url) =>
		{
			await assert.rejects(checkLive(url, options), (error: Error) => !/care-points/.test(error.message));
		});
	});
});

// The job that runs the check after the publication installs nothing: what the command loads
// at the start, through its static imports, may come from Node and from this repository only.
describe("the command of the check after the publication", () =>
{
	it("loads nothing from node_modules", () =>
	{
		const entry = fileURLToPath(new URL("../../scripts/care-publish.ts", import.meta.url));
		const seen = new Set<string>();
		const outside: string[] = [];
		const walk = (file: string): void =>
		{
			if (seen.has(file))
			{
				return;
			}
			seen.add(file);
			for (const found of readFileSync(file, "utf8").matchAll(/^(?:import|export)\b[^;]*?\bfrom\s+"([^"]+)";/gm))
			{
				const target = found[1]!;
				if (target.startsWith("."))
				{
					walk(resolve(dirname(file), target));
				}
				else if (!target.startsWith("node:"))
				{
					outside.push(`${file}: ${target}`);
				}
			}
		};
		walk(entry);
		assert.ok(seen.size >= 8, `only ${seen.size} files were read`);
		assert.deepEqual(outside, []);
	});

	it("keeps the libraries of the site for the steps that need them, loaded when those steps run", () =>
	{
		const source = readFileSync(new URL("../../scripts/care-publish.ts", import.meta.url), "utf8");
		assert.equal([...source.matchAll(/await import\("\.\/care-(?:archive|site)\.ts"\)/g)].length, 3);
	});
});
