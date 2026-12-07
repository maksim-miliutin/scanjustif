import assert from "node:assert/strict";
import { describe, it } from "node:test";

import type { Fetch } from "../../scripts/care-net.ts";
import {
	buildExists,
	FINESS_DATASET,
	newestFiness,
	pickProtomaps,
	protomapsUrl,
	resolveSources,
	RPPS_DATASET,
	RPPS_RESOURCE,
	rppsExtract,
} from "../../scripts/care-sources.ts";

// The datasets as data.gouv.fr describes them: one resource for each monthly snapshot of FINESS+,
// one that the daily file replaces, and the file of practices of RPPS. Identifiers are invented.
const STATIC = "https://static.data.gouv.fr/resources";

const monthly = (month: string, stamp: string) => ({
	id: `00000000-0000-0000-0000-${month.padStart(12, "0")}`,
	title: `finess-structures-mensuel-${month}.json.gz`,
	url: `${STATIC}/finess-structures-1/${stamp}/finess-structures-mensuel-${month}.json.gz`,
	last_modified: "2026-11-01T03:22:10.634000+00:00",
});

const FINESS = {
	resources: [
		monthly("202610", "20261101-032138"),
		monthly("202609", "20261001-021940"),
		{ id: "daily", title: "finess-structures-journalier-20261129.json.gz", url: `${STATIC}/finess-structures-1/20261129-032143/finess-structures-journalier-20261129.json.gz` },
		monthly("202608", "20260901-021627"),
	],
};

const RPPS = {
	resources: [
		{ id: "another", title: "other.txt", url: `${STATIC}/rpps/20261205-010000/other.txt`, last_modified: "2026-12-05T01:00:00+00:00" },
		{ id: RPPS_RESOURCE, title: "ps-libreacces-personne-activite.txt", url: `${STATIC}/rpps/20261205-031200/ps-libreacces-personne-activite.txt`, last_modified: "2026-12-05T03:12:00.123000+00:00" },
	],
};

describe("newestFiness", () =>
{
	it("takes the newest monthly snapshot, with its month", () =>
	{
		assert.deepEqual(newestFiness(FINESS), {
			url: `${STATIC}/finess-structures-1/20261101-032138/finess-structures-mensuel-202610.json.gz`,
			date: "2026-10",
		});
	});

	it("does not depend on the order of the resources, and a new year comes after the old one", () =>
	{
		const resources = [monthly("202512", "20260101-000000"), monthly("202601", "20260201-000000"), monthly("202511", "20251201-000000")];
		assert.equal(newestFiness({ resources }).date, "2026-01");
		assert.equal(newestFiness({ resources: [...resources].reverse() }).date, "2026-01");
	});

	it("leaves out the daily file, a month that does not exist and a name that only starts like a snapshot", () =>
	{
		const resources = [
			monthly("202613", "20261201-000000"),
			{ ...monthly("202611", "20261201-000000"), title: "finess-structures-mensuel-202611.json.gz.bak" },
			{ ...monthly("202611", "20261201-000000"), title: "x-finess-structures-mensuel-202611.json.gz" },
			monthly("202609", "20261001-021940"),
		];
		assert.equal(newestFiness({ resources }).date, "2026-09");
	});

	it("stops when there is no snapshot, or no list of resources", () =>
	{
		assert.throws(() => newestFiness({ resources: [FINESS.resources[2]] }), /no monthly snapshot/);
		assert.throws(() => newestFiness({}), /no list of resources/);
		assert.throws(() => newestFiness(null), /no list of resources/);
	});

	it("refuses a file that is not at static.data.gouv.fr, or whose address a shell could read as more than an address", () =>
	{
		for (const url of [
			"https://evil.example/finess-structures-mensuel-202610.json.gz",
			"http://static.data.gouv.fr/resources/a/finess-structures-mensuel-202610.json.gz",
			"https://static.data.gouv.fr.evil.example/a",
			"https://static.data.gouv.fr/resources/a b",
			"https://static.data.gouv.fr/resources/a;touch x",
			"https://static.data.gouv.fr/resources/a?x=$(id)",
			"https://static.data.gouv.fr/resources/a\nGITHUB_ENV=1",
		])
		{
			assert.throws(() => newestFiness({ resources: [{ ...monthly("202610", "20261101-032138"), url }] }), /not at static\.data\.gouv\.fr/, url);
		}
	});
});

describe("rppsExtract", () =>
{
	it("takes the file of practices by its identifier, and the day it was changed", () =>
	{
		assert.deepEqual(rppsExtract(RPPS), {
			url: `${STATIC}/rpps/20261205-031200/ps-libreacces-personne-activite.txt`,
			date: "2026-12-05",
		});
	});

	it("stops when the resource has left its dataset, has no date or is not at static.data.gouv.fr", () =>
	{
		assert.throws(() => rppsExtract({ resources: [RPPS.resources[0]] }), /no longer in its dataset/);
		assert.throws(() => rppsExtract({ resources: [{ ...RPPS.resources[1], last_modified: undefined }] }), /no date of last change/);
		assert.throws(() => rppsExtract({ resources: [{ ...RPPS.resources[1], last_modified: "yesterday" }] }), /no date of last change/);
		assert.throws(() => rppsExtract({ resources: [{ ...RPPS.resources[1], url: "https://example.test/x" }] }), /not at static\.data\.gouv\.fr/);
	});
});

/** The builds of these days exist; asked for any other, the answer is no. */
function builds(...days: string[])
{
	const asked: string[] = [];

	return {
		asked,
		exists: async (url: string) =>
		{
			asked.push(url);

			return days.some((day) => url === protomapsUrl(day));
		},
	};
}

describe("pickProtomaps", () =>
{
	const today = new Date("2026-12-07T09:30:00Z");

	it("takes today's build when it is there", async () =>
	{
		const found = await pickProtomaps({ requested: "", today, exists: builds("20261207", "20261206").exists });
		assert.deepEqual(found, { url: "https://build.protomaps.com/20261207.pmtiles", date: "2026-12-07" });
	});

	it("goes back day by day when the build of today is not made yet", async () =>
	{
		const source = builds("20261205");
		const found = await pickProtomaps({ requested: "", today, exists: source.exists });
		assert.equal(found.date, "2026-12-05");
		assert.deepEqual(source.asked.map((url) => url.slice(-16, -8)), ["20261207", "20261206", "20261205"]);
	});

	it("goes back over the end of a month and of a year", async () =>
	{
		assert.equal((await pickProtomaps({ requested: "", today: new Date("2027-01-01T00:20:00Z"), exists: builds("20261230").exists })).date, "2026-12-30");
	});

	it("stops after the week that Protomaps keeps", async () =>
	{
		const source = builds("20261130");
		await assert.rejects(pickProtomaps({ requested: "", today, exists: source.exists }), /no build among the last 7 days/);
		assert.equal(source.asked.length, 7);
	});

	it("takes the build that is asked for, and says when it is gone", async () =>
	{
		assert.equal((await pickProtomaps({ requested: "20261203", today, exists: builds("20261203", "20261207").exists })).url, protomapsUrl("20261203"));
		await assert.rejects(pickProtomaps({ requested: "20261101", today, exists: builds("20261207").exists }), /no build for 20261101.*last week/);
	});

	it("refuses what is not a day, before it asks anyone", async () =>
	{
		const source = builds("20261207");
		for (const requested of ["2026-12-05", "latest", "20261340", "20260230", "2026120", "202612055", "20261205; id", " 20261205"])
		{
			await assert.rejects(pickProtomaps({ requested, today, exists: source.exists }), /must be a day written AAAAMMJJ/, requested);
		}
		assert.deepEqual(source.asked, []);
	});
});

/** A `fetch` that answers each address with a status, and counts the calls. */
function statuses(table: Record<string, number | Error | (number | Error)[]>): { fetch: Fetch; methods: string[] }
{
	const methods: string[] = [];
	const seen = new Map<string, number>();

	return {
		methods,
		fetch: async (url, init) =>
		{
			methods.push(init?.method ?? "GET");
			const entry = table[url] ?? 404;
			const list = Array.isArray(entry) ? entry : [entry];
			const at = seen.get(url) ?? 0;
			seen.set(url, at + 1);
			const answer = list[Math.min(at, list.length - 1)]!;
			if (answer instanceof Error)
			{
				throw answer;
			}

			return new Response(null, { status: answer });
		},
	};
}

describe("buildExists", () =>
{
	const url = protomapsUrl("20261207");
	const wait = async () => undefined;

	it("says yes for a build, and no for a missing one, asking with HEAD", async () =>
	{
		const source = statuses({ [url]: 200 });
		assert.equal(await buildExists(source.fetch, wait)(url), true);
		assert.equal(await buildExists(source.fetch, wait)(protomapsUrl("20261206")), false);
		assert.deepEqual(source.methods, ["HEAD", "HEAD"]);
	});

	it("takes a refused key for a missing build, as a bucket does for a file that is not there", async () =>
	{
		assert.equal(await buildExists(statuses({ [url]: 403 }).fetch, wait)(url), false);
	});

	it("asks again after a busy answer or a lost connection", async () =>
	{
		assert.equal(await buildExists(statuses({ [url]: [503, new TypeError("fetch failed"), 200] }).fetch, wait)(url), true);
	});

	it("stops on an answer that is neither yes nor no", async () =>
	{
		await assert.rejects(buildExists(statuses({ [url]: 400 }).fetch, wait)(url), /HTTP 400/);
	});
});

describe("resolveSources", () =>
{
	it("gathers the three files with their dates, from the addresses of the services", async () =>
	{
		const answers: Record<string, unknown> = { [FINESS_DATASET]: FINESS, [RPPS_DATASET]: RPPS };
		const fetch: Fetch = async (address, init) =>
		{
			if (address in answers)
			{
				return new Response(JSON.stringify(answers[address]), { status: 200 });
			}

			return new Response(null, { status: init?.method === "HEAD" && address === protomapsUrl("20261206") ? 200 : 404 });
		};
		const sources = await resolveSources({ requested: "", fetch, today: new Date("2026-12-07T05:00:00Z"), wait: async () => undefined });
		assert.deepEqual(sources, {
			finess: { url: `${STATIC}/finess-structures-1/20261101-032138/finess-structures-mensuel-202610.json.gz`, date: "2026-10" },
			rpps: { url: `${STATIC}/rpps/20261205-031200/ps-libreacces-personne-activite.txt`, date: "2026-12-05" },
			protomaps: { url: protomapsUrl("20261206"), date: "2026-12-06" },
		});
	});

	it("names the dataset of FINESS+ and of RPPS as data.gouv.fr serves them", () =>
	{
		assert.match(FINESS_DATASET, /^https:\/\/www\.data\.gouv\.fr\/api\/1\/datasets\/finess-structures-1\/$/);
		assert.match(RPPS_DATASET, /^https:\/\/www\.data\.gouv\.fr\/api\/1\/datasets\/[0-9a-f]{24}\/$/);
	});
});
