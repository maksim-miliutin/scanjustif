import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, describe, it } from "node:test";
import { fileURLToPath } from "node:url";

import { answerName, buildCarePoints, requestName, writeRequests } from "../../scripts/care-build.ts";
import { finessLine, geocoderAnswer, rppsLine, RPPS_HEADER_LINE } from "./care-files.ts";

const root = mkdtempSync(join(tmpdir(), "care-points-"));
const script = fileURLToPath(new URL("../../scripts/care-points.ts", import.meta.url));

after(() => rmSync(root, { recursive: true, force: true }));

let counter = 0;

type Folders = { rpps: string; finess: string; work: string; out: string };

// Two dentists, an optician and an audiologist; a health centre FINESS+ places, a hospital it does not, a hospital it does, a clinic it does.
const ROWS = [
	rppsLine(),
	rppsLine({ "Identifiant PP": "10000000007" }),
	rppsLine({ "Identifiant PP": "10000000002", "Code profession": "28" }),
	rppsLine({
		"Identifiant PP": "10000000003",
		"Code profession": "26",
		"Numéro Voie (coord. structure)": "7",
		"Libellé Voie (coord. structure)": "AUTRE",
		"Code postal (coord. structure)": "75011",
		"Code commune (coord. structure)": "75111",
	}),
];

function folders(rows: readonly string[] = ROWS, more: readonly string[] = []): Folders
{
	const dir = join(root, `case-${++counter}`);
	mkdirSync(dir);
	const rpps = join(dir, "rpps.txt");
	const finess = join(dir, "finess.ndjson");
	writeFileSync(rpps, [RPPS_HEADER_LINE, ...rows].join("\n") + "\n");
	writeFileSync(finess, [
		finessLine(),
		finessLine(
			{
				categorieentiteGeographiqueExercice: "355",
				informationsGeneralesEGE: { numFinessEge: "750000002", nomEgeLong: "HOPITAL FICTIF" },
			},
			{ numeroVoie: "5", ligneQuatre: "5 RUE LOIN", cogCommune: "75113", codePostal: "75013", coordonneesGeographique: undefined },
		),
		finessLine(
			{
				categorieentiteGeographiqueExercice: "101",
				informationsGeneralesEGE: { numFinessEge: "750000003", nomEgeLong: "CENTRE HOSPITALIER FICTIF" },
			},
			{ ligneQuatre: "3 RUE PLACEE", cogCommune: "75105", codePostal: "75005" },
		),
		finessLine(
			{
				categorieentiteGeographiqueExercice: "128",
				statutJuridiqueEj: "95",
				informationsGeneralesEGE: { numFinessEge: "750000004", nomEgeLong: "CLINIQUE FICTIVE" },
			},
			{ ligneQuatre: "8 RUE CLINIQUE", cogCommune: "75114", codePostal: "75014" },
		),
		...more,
	].join("\n") + "\n");

	return { rpps, finess, work: join(dir, "work"), out: join(dir, "out") };
}

const DATES = { finessDate: "2026-12", rppsDate: "2026-12-05" };

async function withAnswers(files: Folders, changes?: (street: string) => Record<string, string>, skip: readonly string[] = [])
{
	await writeRequests(files);
	for (const name of readdirSync(files.work))
	{
		const department = /^request-(\d{2})\.csv$/.exec(name)![1]!;
		if (!skip.includes(answerName(department)))
		{
			writeFileSync(join(files.work, answerName(department)), geocoderAnswer(readFileSync(join(files.work, name), "utf8"), changes));
		}
	}
}

describe("building the care points", () =>
{
	it("writes the points file, in order, with the dates of the sources", async () =>
	{
		const files = folders();
		await withAnswers(files);

		await buildCarePoints({ ...files, ...DATES });

		const written = JSON.parse(readFileSync(join(files.out, "care-points.json"), "utf8"));
		assert.deepEqual(written.sources, { finess: "2026-12", rpps: "2026-12-05" });
		assert.deepEqual(written.points.map((point: { place: string; kind: string }) => `${point.place} ${point.kind}`), [
			"75105 hospital",
			"75111 audiologist",
			"75113 hospital",
			"75114 clinic",
			"75115 health-centre",
			"75120 dentist",
			"75120 optician",
		]);
		assert.deepEqual(Object.keys(written.places), ["75105", "75111", "75113", "75114", "75115", "75120"]);
		assert.deepEqual(written.places["75114"], { name: "14e arrondissement", department: "75", grandParis: true });
		assert.equal(written.points.find((point: { kind: string }) => point.kind === "dentist").count, 2);
	});

	it("carries no name, phone or practitioner number", async () =>
	{
		const files = folders();
		await withAnswers(files);

		await buildCarePoints({ ...files, ...DATES });

		for (const name of ["care-points.json", "care-report.json"])
		{
			assert.doesNotMatch(readFileSync(join(files.out, name), "utf8"), /FICTIVENOM|CAMILLE|SELARL|0100000000|1000000000/, name);
		}
	});

	it("reports what it read, what the geocoder found and what stays off the map", async () =>
	{
		const files = folders([...ROWS, rppsLine({ "Identifiant PP": "10000000009", "Numéro Voie (coord. structure)": "9" })]);
		await withAnswers(files, (street): Record<string, string> => /^[59] /.test(street) ? { result_type: "street" } : {});

		const report = await buildCarePoints({ ...files, ...DATES });

		assert.deepEqual(report, {
			sources: { finess: "2026-12", rpps: "2026-12-05" },
			read: { rppsLines: 5, practices: 5, facilities: 4 },
			addresses: { sent: 7, placed: 5 },
			points: { total: 6, byKind: { hospital: 1, clinic: 1, "health-centre": 1, dentist: 1, optician: 1, audiologist: 1 } },
			unplaced: {
				practices: 1,
				facilities: [{ finess: "750000002", name: "HOPITAL FICTIF", street: "5 RUE LOIN", postcode: "75013" }],
			},
			unsorted: [],
		});
		assert.deepEqual(JSON.parse(readFileSync(join(files.out, "care-report.json"), "utf8")), report);
	});

	it("asks for the answer of a department that has none", async () =>
	{
		const boulogne = rppsLine({ "Identifiant PP": "10000000011", "Code postal (coord. structure)": "92100", "Code commune (coord. structure)": "92012" });
		const files = folders([...ROWS, boulogne]);
		await withAnswers(files, undefined, [answerName("92")]);

		await assert.rejects(buildCarePoints({ ...files, ...DATES }), new RegExp(`${answerName("92")} is missing.*${requestName("92")}`));
		assert.equal(existsSync(files.out), false);
	});

	it("stops on an answer that has fewer rows than its request", async () =>
	{
		const files = folders();
		await withAnswers(files);
		const path = join(files.work, answerName("75"));
		writeFileSync(path, readFileSync(path, "utf8").split("\n").slice(0, 1).join("\n") + "\n");

		await assert.rejects(buildCarePoints({ ...files, ...DATES }), /answer-75\.csv has 0 rows, request-75\.csv has 6/);
	});

	it("stops when the geocoder found fewer than half of the addresses", async () =>
	{
		const files = folders();
		await withAnswers(files, () => ({ result_type: "street" }));

		await assert.rejects(buildCarePoints({ ...files, ...DATES }), /0 of 6 addresses/);
		assert.equal(existsSync(files.out), false);
	});

	it("leaves off the map and reports the hospitals and clinics whose legal status is not known, when they are few", async () =>
	{
		// Twenty-one hospitals more: one without a known status is under one in twenty.
		const hospitals = Array.from({ length: 20 }, (_, index) => finessLine({
			categorieentiteGeographiqueExercice: "355",
			statutJuridiqueEj: "13",
			informationsGeneralesEGE: { numFinessEge: `75010${String(index).padStart(4, "0")}`, nomEgeLong: `HOPITAL ${index}` },
		}, { ligneQuatre: `${index + 20} RUE HOPITAL`, cogCommune: "75112", codePostal: "75012" }));
		const unknown = finessLine({
			categorieentiteGeographiqueExercice: "365",
			statutJuridiqueEj: "000",
			informationsGeneralesEGE: { numFinessEge: "750009999", nomEgeLong: "CLINIQUE SANS STATUT" },
		}, { ligneQuatre: "1 RUE INCONNUE", cogCommune: "75112", codePostal: "75012" });
		const files = folders(ROWS, [...hospitals, unknown]);
		await withAnswers(files);

		const report = await buildCarePoints({ ...files, ...DATES });

		assert.deepEqual(report.unsorted, [{ finess: "750009999", name: "CLINIQUE SANS STATUT", status: "000" }]);
		const written = JSON.parse(readFileSync(join(files.out, "care-points.json"), "utf8"));
		assert.doesNotMatch(JSON.stringify(written), /SANS STATUT/);
	});

	it("stops when more than one hospital or clinic in twenty has no known legal status", async () =>
	{
		const unknown = finessLine({
			categorieentiteGeographiqueExercice: "365",
			statutJuridiqueEj: "",
			informationsGeneralesEGE: { numFinessEge: "750009999", nomEgeLong: "CLINIQUE SANS STATUT" },
		}, { ligneQuatre: "1 RUE INCONNUE", cogCommune: "75112", codePostal: "75012" });
		const files = folders(ROWS, [unknown]);
		await withAnswers(files);

		await assert.rejects(buildCarePoints({ ...files, ...DATES }), /1 of 4 hospitals and clinics have no known legal status/);
		assert.equal(existsSync(files.out), false);
	});

	it("stops when a kind has no point at all", async () =>
	{
		const files = folders([rppsLine(), rppsLine({ "Identifiant PP": "10000000002", "Code profession": "28" })]);
		await withAnswers(files);

		await assert.rejects(buildCarePoints({ ...files, ...DATES }), /No point for audiologist/);
		assert.equal(existsSync(files.out), false);
	});

	it("refuses a date that is not a date", async () =>
	{
		const files = folders();
		await withAnswers(files);

		await assert.rejects(buildCarePoints({ ...files, ...DATES, rppsDate: "hier" }), /--rpps-date/);
		await assert.rejects(buildCarePoints({ ...files, ...DATES, finessDate: "2026-12-05-01" }), /--finess-date/);
	});
});

describe("care-points command", () =>
{
	function run(...args: string[])
	{
		return spawnSync(process.execPath, [script, ...args], { encoding: "utf8" });
	}

	it("writes the requests and says which files to send", () =>
	{
		const files = folders();

		const result = run("request", "--rpps", files.rpps, "--finess", files.finess, "--work", files.work);

		assert.equal(result.status, 0, result.stderr);
		assert.deepEqual(readdirSync(files.work).sort(), ["request-75.csv"]);
		assert.match(result.stdout, /request-75\.csv/);
	});

	it("builds the points from the answers", async () =>
	{
		const files = folders();
		await withAnswers(files);

		const result = run("build", "--rpps", files.rpps, "--finess", files.finess, "--work", files.work, "--out", files.out, "--rpps-date", "2026-12-05", "--finess-date", "2026-12");

		assert.equal(result.status, 0, result.stderr);
		assert.ok(existsSync(join(files.out, "care-points.json")));
		assert.match(result.stdout, /7 points/);
	});

	it("fails with the reason and a non-zero status", () =>
	{
		const files = folders();

		const result = run("build", "--rpps", files.rpps, "--finess", files.finess, "--work", files.work, "--out", files.out, "--rpps-date", "2026-12-05", "--finess-date", "2026-12");

		assert.equal(result.status, 1);
		assert.match(result.stderr, /answer-\d\d\.csv is missing/);
	});

	it("names a missing option and shows how to call it", () =>
	{
		const result = run("request", "--rpps", "x");

		assert.equal(result.status, 1);
		assert.match(result.stderr, /Missing --finess/);
		assert.match(result.stderr, /Usage/);
	});

	it("refuses a command it does not know", () =>
	{
		const result = run("publish");

		assert.equal(result.status, 1);
		assert.match(result.stderr, /Unknown command publish/);
		assert.match(result.stderr, /Usage/);
	});
});
