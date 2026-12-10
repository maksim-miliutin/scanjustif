import assert from "node:assert/strict";
import { execFile, spawnSync } from "node:child_process";
import { copyFileSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, describe, it } from "node:test";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { gzipSync } from "node:zlib";

import { parseCareFile } from "../../src/domain/care/file.ts";
import { readFinessLine } from "../../src/domain/care/finess.ts";
import { formOf, serve } from "../support/server.ts";
import { fictitiousArchive, MAX_ZOOM } from "../support/tiles.ts";
import { finessLine, geocoderAnswer, rppsLine, RPPS_HEADER_LINE } from "./care-files.ts";

const run = promisify(execFile);
const publish = fileURLToPath(new URL("../../scripts/care-publish.ts", import.meta.url));
const points = fileURLToPath(new URL("../../scripts/care-points.ts", import.meta.url));
const filter = fileURLToPath(new URL("../../scripts/finess-region.jq", import.meta.url));

const root = mkdtempSync(join(tmpdir(), "care-publish-"));
after(() => rmSync(root, { recursive: true, force: true }));

let counter = 0;
const folder = (): string => mkdirSync(join(root, `case-${++counter}`)) ?? join(root, `case-${counter}`);

type Result = { code: number; stdout: string; stderr: string };

async function node(script: string, args: string[]): Promise<Result>
{
	try
	{
		const { stdout, stderr } = await run(process.execPath, [script, ...args]);

		return { code: 0, stdout, stderr };
	}
	catch (error)
	{
		const failed = error as { code: number; stdout: string; stderr: string };

		return { code: failed.code, stdout: failed.stdout, stderr: failed.stderr };
	}
}

const hasJq = spawnSync("jq", ["--version"]).status === 0;

/** A site as FINESS+ writes it, without the legal status that the filter copies there. */
function bare(site: object): object
{
	const { statutJuridiqueEj: _copied, ...rest } = site as Record<string, unknown>;

	return rest;
}

/**
 * The FINESS+ document as the service publishes it: two legal entities, the first with the
 * first two sites, the second with the others, each with its legal status or without one.
 */
function document(sites: object[], statuses: readonly (string | undefined)[] = ["60", "60"]): string
{
	const entity = (numFinessEj: string, status: string | undefined, ege: object[]) => ({
		numFinessEj,
		...(status === undefined ? {} : { informationsGeneralesPMEJ: { numFinessPm: numFinessEj, statutJuridique: status } }),
		ege: ege.map(bare),
	});

	return JSON.stringify({
		schemaVersion: "1",
		generatedAt: "2026-12-01",
		pmej: [entity("750000000", statuses[0], sites.slice(0, 2)), entity("690000000", statuses[1], sites.slice(2))],
		gco: [],
		gcc: [],
	});
}

const site = (changes: Record<string, unknown> = {}, address = {}) => JSON.parse(finessLine(changes, address)) as Record<string, unknown>;

describe("the filter of FINESS+", { skip: hasJq ? false : "jq is not installed" }, () =>
{
	function cut(text: string): string[]
	{
		const done = spawnSync("jq", ["--compact-output", "--from-file", filter], { input: text, encoding: "utf8" });
		assert.equal(done.status, 0, done.stderr);

		return done.stdout.split("\n").filter((line) => line !== "");
	}

	const lyon = site({ informationsGeneralesEGE: { numFinessEge: "690000001" } }, { cogCommune: "69123", codePostal: "69001" });
	const alone = site({ informationsGeneralesEGE: { numFinessEge: "750000004" }, adresse: { usageAdresse: "03", ligneQuatre: "9 RUE SEULE", cogCommune: "75111", coordonneesGeographique: { directionLatitude: "48.85", directionLongitude: "2.38", scoreBAN: "0.9" } } });
	const none = site({ informationsGeneralesEGE: { numFinessEge: "750000005" }, adresse: undefined });
	const number = site({ informationsGeneralesEGE: { numFinessEge: "750000006" } }, { cogCommune: 75112 });
	const postal = site({ informationsGeneralesEGE: { numFinessEge: "690000002" }, adresse: [{ usageAdresse: "01", cogCommune: "75101" }, { usageAdresse: "03", ligneQuatre: "1 RUE LOIN", cogCommune: "69123" }] });

	it("keeps the sites that have an address in the region, one on each line, with the legal status of their entity", () =>
	{
		const sites = [site(), lyon, alone, none, number];
		const lines = cut(document(sites));
		assert.deepEqual(lines.map((line) => JSON.parse(line)), [sites[0], sites[2], sites[4]]);
	});

	it("copies on each site the legal status of the entity that runs it, or nothing when the entity has none", () =>
	{
		const sites = [site(), site({ informationsGeneralesEGE: { numFinessEge: "750000007" } }), alone];
		const statuses = (found: string[]) => found.map((line) => (JSON.parse(line) as { statutJuridiqueEj: string }).statutJuridiqueEj);

		assert.deepEqual(statuses(cut(document(sites, ["13", "95"]))), ["13", "13", "95"]);
		assert.deepEqual(statuses(cut(document(sites, ["13", undefined]))), ["13", "13", ""]);
		assert.equal(readFinessLine(cut(document([site({ categorieentiteGeographiqueExercice: "365" })], ["95"]))[0]!)?.kind, "clinic");
	});

	it("keeps the communes of the eight departments of the region, and leaves out those around it", () =>
	{
		const ofTown = (code: string) => site({ informationsGeneralesEGE: { numFinessEge: `9${code}`, nomEgeLong: code } }, { cogCommune: code });
		const inside = ["78646", "92012", "93008", "94028", "77284", "91027", "95018"];
		// The Oise, the Loiret, the Seine-Maritime, Paris without its district, the Deux-Sèvres, and Lyon.
		const outside = ["60057", "45234", "76540", "75000", "75056", "79191", "69381"];
		const kept = cut(document([...outside.map(ofTown), ...inside.map(ofTown)])).map((line) => (JSON.parse(line) as { informationsGeneralesEGE: { numFinessEge: string } }).informationsGeneralesEGE.numFinessEge);
		assert.deepEqual(kept, inside.map((code) => `9${code}`));
	});

	it("leaves the choice of the address of use to the script: a site with Paris as a postal address only still comes out", () =>
	{
		const lines = cut(document([postal, site(), lyon]));
		assert.equal(lines.length, 2);
		assert.equal(readFinessLine(lines[0]!), null);
		assert.equal(readFinessLine(lines[1]!)?.finess, "750000001");
	});

	it("never drops a site that the script would keep", () =>
	{
		const sites = [site(), alone, number, site({ categorieentiteGeographiqueExercice: "355" }), lyon, none, postal];
		const kept = cut(document(sites)).map((line) => readFinessLine(line)?.finess);
		const expected = sites.map((each) => readFinessLine(JSON.stringify(each))?.finess).filter((found) => found !== undefined);
		assert.ok(expected.length >= 3);
		assert.deepEqual(kept.filter((found) => found !== undefined), expected);
	});

	it("gives nothing for a document without a site, and stops on a document that is not JSON", () =>
	{
		assert.deepEqual(cut(JSON.stringify({ pmej: [{ ege: [] }] })), []);
		assert.notEqual(spawnSync("jq", ["--compact-output", "--from-file", filter], { input: "<html>", encoding: "utf8" }).status, 0);
	});
});

describe("care-publish", () =>
{
	it("prints the box of Paris as west, south, east, north", async () =>
	{
		assert.deepEqual(await node(publish, ["bbox"]), { code: 0, stdout: "1.4,48.09,3.6,49.27\n", stderr: "" });
	});

	it("tells its use when it is called wrong", async () =>
	{
		for (const args of [[], ["publish"], ["geocode"], ["archive", "--file", "x"], ["archive", "--file", "x", "--max-zoom", "16"], ["archive", "--file", "x", "--max-zoom", "high"], ["live"], ["bbox", "--nothing", "1"]])
		{
			const result = await node(publish, args);
			assert.equal(result.code, 1, args.join(" "));
			assert.match(result.stderr, /Usage, the steps of the publication/, args.join(" "));
		}
	});

	it("checks an archive, writes its log, and fails with the problems when it is not right", async () =>
	{
		const dir = folder();
		writeFileSync(join(dir, "region.pmtiles"), fictitiousArchive());
		const good = await node(publish, ["archive", "--file", join(dir, "region.pmtiles"), "--max-zoom", String(MAX_ZOOM), "--source-url", "https://build.protomaps.com/20261206.pmtiles", "--source-date", "2026-12-06", "--log", join(dir, "archive.json")]);
		assert.equal(good.code, 0, good.stderr);
		assert.match(good.stdout, /tiles, zoom 0 to 12, layers of the middle tile: earth, water, roads, places/);
		const log = JSON.parse(readFileSync(join(dir, "archive.json"), "utf8"));
		assert.deepEqual(log.source, { url: "https://build.protomaps.com/20261206.pmtiles", date: "2026-12-06" });
		assert.deepEqual(log.problems, []);
		assert.equal(log.archive.maxZoom, MAX_ZOOM);

		const bad = await node(publish, ["archive", "--file", join(dir, "region.pmtiles"), "--max-zoom", "15", "--log", join(dir, "bad.json")]);
		assert.equal(bad.code, 1);
		assert.match(bad.stderr, /The archive cannot be published:\n- it stops at zoom 12, 15 was asked/);
		assert.deepEqual(JSON.parse(readFileSync(join(dir, "bad.json"), "utf8")).problems, ["it stops at zoom 12, 15 was asked"]);
	});
});

// The whole publication as the workflow runs it, on invented files: the sites of the region cut
// from a FINESS+ document, the requests, a geocoder of our own, the points, the archive, the
// site with both files, and the check of the site as a host serves it.
describe("the publication, rehearsed", () =>
{
	it("goes from the directories to the checked site, and then to the check of the published one", async () =>
	{
		const dir = folder();
		const work = join(dir, "work");
		const out = join(dir, "out");

		// FINESS+: the document, cut by jq when it is there, else as the filter would cut it.
		// A health centre and a hospital run by an association; a site in Lyon and a clinic run by a company.
		const sites = [
			site(),
			site({ categorieentiteGeographiqueExercice: "355", informationsGeneralesEGE: { numFinessEge: "750000002", nomEgeLong: "HOPITAL FICTIF" } }, { ligneQuatre: "3 RUE PLACEE", cogCommune: "75105", codePostal: "75005" }),
			site({ informationsGeneralesEGE: { numFinessEge: "690000001" } }, { cogCommune: "69123", codePostal: "69001" }),
			site({ categorieentiteGeographiqueExercice: "128", informationsGeneralesEGE: { numFinessEge: "750000004", nomEgeLong: "CLINIQUE FICTIVE" } }, { ligneQuatre: "8 RUE CLINIQUE", cogCommune: "75114", codePostal: "75014" }),
		];
		const finess = join(dir, "finess.ndjson");
		if (hasJq)
		{
			writeFileSync(join(dir, "finess.json.gz"), gzipSync(document(sites, ["60", "95"])));
			const cut = spawnSync("sh", ["-c", `gunzip --stdout "${join(dir, "finess.json.gz")}" | jq --compact-output --from-file "${filter}" > "${finess}"`]);
			assert.equal(cut.status, 0, String(cut.stderr));
		}
		else
		{
			writeFileSync(finess, [sites[0], sites[1], { ...sites[3], statutJuridiqueEj: "95" }].map((each) => JSON.stringify(each)).join("\n") + "\n");
		}
		assert.equal(readFileSync(finess, "utf8").trim().split("\n").length, 3);

		// RPPS: two dentists at one address, an optician and an audiologist at others.
		const rpps = join(dir, "rpps.txt");
		writeFileSync(rpps, [
			RPPS_HEADER_LINE,
			rppsLine(),
			rppsLine({ "Identifiant PP": "10000000007" }),
			rppsLine({ "Identifiant PP": "10000000002", "Code profession": "28" }),
			rppsLine({ "Identifiant PP": "10000000003", "Code profession": "26", "Numéro Voie (coord. structure)": "7", "Libellé Voie (coord. structure)": "AUTRE", "Code postal (coord. structure)": "75011", "Code commune (coord. structure)": "75111" }),
		].join("\n") + "\n");

		const requested = await node(points, ["request", "--rpps", rpps, "--finess", finess, "--work", work]);
		assert.equal(requested.code, 0, requested.stderr);
		assert.ok(readdirSync(work).every((name) => /^request-\d{2}\.csv$/.test(name)));

		// The geocoder of our own: the form of the service, and an answer for every line.
		const geocoder = await serve(async (request, response) =>
		{
			const form = await formOf(request);
			response.end(geocoderAnswer(await (form.get("data") as File).text()));
		});
		try
		{
			const geocoded = await node(publish, ["geocode", "--work", work, "--url", `${geocoder.url}/geocodage/search/csv`]);
			assert.equal(geocoded.code, 0, geocoded.stderr);
		}
		finally
		{
			await geocoder.close();
		}

		const built = await node(points, ["build", "--rpps", rpps, "--finess", finess, "--work", work, "--out", out, "--rpps-date", "2026-12-05", "--finess-date", "2026-10"]);
		assert.equal(built.code, 0, built.stderr);
		assert.deepEqual(readdirSync(out).sort(), ["care-points.json", "care-report.json"]);

		// The archive, as pmtiles would cut it, and the site as the workflow assembles it.
		const archive = join(out, "region.pmtiles");
		writeFileSync(archive, fictitiousArchive());
		const checked = await node(publish, ["archive", "--file", archive, "--max-zoom", String(MAX_ZOOM), "--log", join(out, "archive.json")]);
		assert.equal(checked.code, 0, checked.stderr);

		const dist = join(dir, "dist");
		mkdirSync(join(dist, "care/fonts"), { recursive: true });
		writeFileSync(join(dist, "index.html"), "<!doctype html>");
		writeFileSync(join(dist, "care/fonts/glyphs.pbf"), "glyphs");
		for (const name of ["care-points.json", "region.pmtiles"])
		{
			copyFileSync(join(out, name), join(dist, "care", name));
		}
		const site92 = await node(publish, ["site", "--dist", dist, "--max-zoom", String(MAX_ZOOM)]);
		assert.equal(site92.code, 0, site92.stderr);
		assert.match(site92.stdout, /^site .* MB; 6 points \(FINESS\+ 2026-10, RPPS 2026-12-05\); archive .* MB$/m);

		// Nothing of the directories is in what leaves: not a name, not a firm, not a number of RPPS.
		const leaving = readFileSync(join(dist, "care/care-points.json"), "utf8");
		for (const secret of ["FICTIVENOM", "CAMILLE", "SELARL", "10000000001", "0100000000"])
		{
			assert.ok(!leaving.includes(secret), secret);
		}
		const read = parseCareFile(JSON.parse(leaving)).points;
		assert.deepEqual(read.map((point) => point.kind).sort(), ["audiologist", "clinic", "dentist", "health-centre", "hospital", "optician"]);
		const dentists = read.find((point) => point.kind === "dentist");
		assert.ok(dentists?.kind === "dentist" && dentists.count === 2, "two dentists share one address");

		// The published site, as a host serves it: files whole, the archive by ranges.
		const host = await serve((request, response) =>
		{
			const path = (request.url ?? "").replace(/^\/scanjustif\//, "");
			let bytes: Buffer;
			try
			{
				bytes = readFileSync(join(dist, path));
			}
			catch
			{
				response.statusCode = 404;
				response.end("not found");

				return;
			}

			const range = /^bytes=(\d+)-(\d+)$/.exec(request.headers.range ?? "");
			if (range)
			{
				const to = Math.min(Number(range[2]), bytes.length - 1);
				response.statusCode = 206;
				response.setHeader("content-range", `bytes ${range[1]}-${to}/${bytes.length}`);
				response.end(bytes.subarray(Number(range[1]), to + 1));

				return;
			}

			response.end(bytes);
		});
		try
		{
			const live = await node(publish, ["live", "--site", `${host.url}/scanjustif/`]);
			assert.equal(live.code, 0, live.stderr);
			assert.match(live.stdout, /care\/care-points\.json: 6 points, FINESS\+ 2026-10, RPPS 2026-12-05\ncare\/region\.pmtiles: 206 for 100 bytes/);
		}
		finally
		{
			await host.close();
		}
	});
});
