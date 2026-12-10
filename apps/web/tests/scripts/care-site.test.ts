import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, truncateSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { after, describe, it } from "node:test";

import { MAX_ARCHIVE_BYTES } from "../../scripts/care-archive.ts";
import { checkSite, MAX_SITE_BYTES, styleLayers } from "../../scripts/care-site.ts";
import { CARE_FILE } from "../support/care.ts";
import { fictitiousArchive, MAX_ZOOM } from "../support/tiles.ts";

const root = mkdtempSync(join(tmpdir(), "care-site-"));
after(() => rmSync(root, { recursive: true, force: true }));

let counter = 0;

type Parts = { points?: string | null; archive?: Uint8Array | string | null; extra?: Record<string, string> };

/** A built site: the page, its code, the fonts of the map, and the two files of the publication. */
function site({ points = JSON.stringify(CARE_FILE), archive = fictitiousArchive(), extra = {} }: Parts = {}): string
{
	const dist = join(root, `site-${++counter}`);
	const files: Record<string, string | Uint8Array> = {
		"index.html": "<!doctype html><title>Invented</title>",
		"assets/app.js": "console.log('invented')",
		"care/fonts/noto-sans-regular/0-255.pbf": "glyphs",
		...extra,
	};
	if (points !== null)
	{
		files["care/care-points.json"] = points;
	}
	if (archive !== null)
	{
		files["care/region.pmtiles"] = archive;
	}
	for (const [name, content] of Object.entries(files))
	{
		mkdirSync(dirname(join(dist, name)), { recursive: true });
		writeFileSync(join(dist, name), content);
	}

	return dist;
}

const OPTIONS = { maxZoom: MAX_ZOOM };

async function problemsOf(dist: string, options = OPTIONS): Promise<string[]>
{
	try
	{
		await checkSite(dist, options);
	}
	catch (error)
	{
		return String(error instanceof Error ? error.message : error).split("\n- ").slice(1);
	}

	return [];
}

describe("checkSite", () =>
{
	it("accepts a site with the points and the archive, and reports what it holds", async () =>
	{
		const report = await checkSite(site(), OPTIONS);
		assert.equal(report.points, CARE_FILE.points.length);
		assert.deepEqual(report.sources, CARE_FILE.sources);
		assert.equal(report.archive.maxZoom, MAX_ZOOM);
		assert.ok(report.siteBytes > report.archive.bytes);
		assert.ok(report.notes.length > 0);
	});

	it("refuses what the publication must leave out of the site: the report, the requests, the extracts", async () =>
	{
		const problems = await problemsOf(site({ extra: { "care/care-report.json": "{}", "care/request-05.csv": "a", "care/rpps.txt": "a", "care/answers/answer-05.csv": "a" } }));
		assert.deepEqual(problems.sort(), [
			"care/answers must not be on the site",
			"care/care-report.json must not be on the site",
			"care/request-05.csv must not be on the site",
			"care/rpps.txt must not be on the site",
		]);
	});

	it("tells that both files are missing when the folder is", async () =>
	{
		const problems = await problemsOf(site({ points: null, archive: null }));
		assert.equal(problems.length, 2);
		assert.match(problems[0]!, /^care\/care-points\.json: .*ENOENT/);
		assert.match(problems[1]!, /^care\/region\.pmtiles: .*ENOENT/);
	});

	it("reads the points as the page does, and refuses what the page would refuse", async () =>
	{
		assert.deepEqual(await problemsOf(site({ points: JSON.stringify({ ...CARE_FILE, points: [] }) })), ["care/care-points.json has no point"]);
		assert.match((await problemsOf(site({ points: "<html>" })))[0]!, /^care\/care-points\.json: /);
		assert.deepEqual(await problemsOf(site({ points: JSON.stringify({ ...CARE_FILE, sources: { finess: "last month", rpps: "2026-12-05" } }) })), ["care/care-points.json: Care points file: its sources are not dates"]);
		const broken = { ...CARE_FILE, points: [{ ...CARE_FILE.points[1], place: "75121" }] };
		assert.deepEqual(await problemsOf(site({ points: JSON.stringify(broken) })), ["care/care-points.json: Care points file: point 0 cannot be read"]);
	});

	it("checks the archive as the map will read it", async () =>
	{
		assert.match((await problemsOf(site({ archive: "<html>Not found</html>".repeat(20) })))[0]!, /^care\/region\.pmtiles: /);
		assert.deepEqual(await problemsOf(site(), { maxZoom: MAX_ZOOM + 1 }), [`care/region.pmtiles: it stops at zoom ${MAX_ZOOM}, ${MAX_ZOOM + 1} was asked`]);
	});

	it("refuses an archive that is too heavy, and a site that does not fit on Pages, and says both", async () =>
	{
		const dist = site();
		truncateSync(join(dist, "care/region.pmtiles"), MAX_ARCHIVE_BYTES + 1);
		truncateSync(join(dist, "assets/app.js"), MAX_SITE_BYTES);
		const problems = await problemsOf(dist);
		assert.ok(problems.some((problem) => /^care\/region\.pmtiles: the archive weighs 500 MB, over the 500 MB allowed/.test(problem)), problems.join("; "));
		assert.ok(problems.some((problem) => /^the site weighs \d+ MB, over the 900 MB kept for Pages$/.test(problem)), problems.join("; "));
	});

	it("tells every problem at once", async () =>
	{
		const problems = await problemsOf(site({ points: "{}", archive: "no", extra: { "care/care-report.json": "{}" } }));
		assert.equal(problems.length, 3);
	});
});

describe("styleLayers", () =>
{
	it("lists, once and in order, the layers of the basemap that the style draws", () =>
	{
		const names = styleLayers();
		assert.deepEqual(names, [...new Set(names)].sort());
		for (const name of ["earth", "water", "roads", "places", "buildings", "landuse"])
		{
			assert.ok(names.includes(name), `${name} is missing from ${names.join(", ")}`);
		}
	});
});
