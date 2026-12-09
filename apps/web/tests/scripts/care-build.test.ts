import assert from "node:assert/strict";
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, describe, it } from "node:test";

import { readCsv } from "../../src/domain/care/csv.ts";
import { addressKey } from "../../src/domain/care/geocode.ts";
import {
	linesOf,
	readFacilities,
	readPractices,
	requestName,
	requestsByDistrict,
	writeRequests,
} from "../../scripts/care-build.ts";
import { finessLine, rppsLine, RPPS_HEADER_LINE } from "./care-files.ts";

const root = mkdtempSync(join(tmpdir(), "care-build-"));

after(() => rmSync(root, { recursive: true, force: true }));

function lines(...texts: string[]): string[]
{
	return texts;
}

describe("care script lines", () =>
{
	it("reads a file line by line, with Unix or Windows line ends", async () =>
	{
		const path = join(root, "ends.txt");
		writeFileSync(path, "a\r\nb\nc");

		const read: string[] = [];
		for await (const line of linesOf(path))
		{
			read.push(line);
		}

		assert.deepEqual(read, ["a", "b", "c"]);
	});

	it("stops on a file that is not there", async () =>
	{
		await assert.rejects(async () =>
		{
			for await (const line of linesOf(join(root, "missing.txt")))
			{
				assert.fail(line);
			}
		}, /ENOENT/);
	});
});

describe("RPPS file", () =>
{
	const header = RPPS_HEADER_LINE;

	it("keeps the care activities of the three professions in Paris and counts the lines read", async () =>
	{
		const { practices, lines: count } = await readPractices(lines(
			header,
			rppsLine(),
			rppsLine({ "Identifiant PP": "10000000002", "Code profession": "28" }),
			rppsLine({ "Identifiant PP": "10000000003", "Code profession": "26" }),
			rppsLine({ "Identifiant PP": "10000000004", "Code profession": "10" }),
			rppsLine({ "Identifiant PP": "10000000005", "Code genre activité": "GENR02" }),
			rppsLine({ "Identifiant PP": "10000000006", "Code commune (coord. structure)": "69381" }),
			"",
		));

		assert.deepEqual(practices.map((practice) => [practice.person, practice.profession]), [
			["10000000001", "dentist"],
			["10000000002", "optician"],
			["10000000003", "audiologist"],
		]);
		assert.equal(count, 6);
	});

	it("carries no name, firm or phone", async () =>
	{
		const { practices } = await readPractices(lines(header, rppsLine()));

		assert.doesNotMatch(JSON.stringify(practices), /FICTIVENOM|CAMILLE|SELARL|0100000000/);
	});

	it("says at which line a short line stops the read", async () =>
	{
		await assert.rejects(readPractices(lines(header, rppsLine(), "10000000009|FICTIVENOM", rppsLine())), /RPPS line 3: .*fields/);
	});

	it("names a column the header lacks", async () =>
	{
		const lacking = header.replace("Code genre activité", "Code autre");

		await assert.rejects(readPractices(lines(lacking, rppsLine())), /Code genre activité/);
	});

	it("stops on an empty file", async () =>
	{
		await assert.rejects(readPractices(lines()), /empty/);
	});
});

describe("FINESS+ file", () =>
{
	it("keeps the open sites of the categories in Paris", async () =>
	{
		const { facilities, unsorted } = await readFacilities(lines(
			finessLine(),
			finessLine({ etatObjet: "I" }),
			finessLine({ categorieentiteGeographiqueExercice: "500" }),
			finessLine({}, { cogCommune: "92050", codePostal: "92000" }),
			"",
		));

		assert.deepEqual(facilities.map((facility) => facility.finess), ["750000001"]);
		assert.deepEqual(unsorted, []);
	});

	it("keeps apart the hospitals and clinics whose legal status is not known", async () =>
	{
		const { facilities, unsorted } = await readFacilities(lines(
			finessLine({ categorieentiteGeographiqueExercice: "355", statutJuridiqueEj: "13", informationsGeneralesEGE: { numFinessEge: "750000002" } }),
			finessLine({ categorieentiteGeographiqueExercice: "365", statutJuridiqueEj: "000", informationsGeneralesEGE: { numFinessEge: "750000003", nomEgeLong: "CLINIQUE SANS STATUT" } }),
			finessLine({ statutJuridiqueEj: "000" }),
		));

		assert.deepEqual(facilities.map((facility) => [facility.finess, facility.kind]), [["750000002", "hospital"], ["750000001", "health-centre"]]);
		assert.deepEqual(unsorted.map((site) => [site.finess, site.name, site.status]), [["750000003", "CLINIQUE SANS STATUT", "000"]]);
	});

	it("says at which line a line that is not JSON stops the read", async () =>
	{
		await assert.rejects(readFacilities(lines(finessLine(), "{\"informationsGeneralesEGE\":")), /FINESS line 2: /);
	});
});

describe("geocoding requests", () =>
{
	async function sources()
	{
		const { practices } = await readPractices(lines(
			RPPS_HEADER_LINE,
			rppsLine(),
			rppsLine({ "Identifiant PP": "10000000002", "Code profession": "28" }),
			rppsLine({ "Identifiant PP": "10000000003", "Libellé Voie (coord. structure)": "AUTRE" }),
		));
		const { facilities } = await readFacilities(lines(finessLine()));

		return { practices, facilities };
	}

	it("makes one request per district, each address once", async () =>
	{
		const { practices, facilities } = await sources();
		const requests = requestsByDistrict(practices, facilities);

		assert.deepEqual([...requests.keys()], [15, 20]);
		assert.deepEqual(readCsv(requests.get(20)!), [
			["key", "street", "postcode", "citycode"],
			[addressKey("39 Avenue FICTIVE", "75120"), "39 Avenue FICTIVE", "75020", "75120"],
			[addressKey("39 Avenue AUTRE", "75120"), "39 Avenue AUTRE", "75020", "75120"],
		]);
		assert.deepEqual(readCsv(requests.get(15)!).slice(1), [
			[addressKey("12 RUE FICTIVE", "75115"), "12 RUE FICTIVE", "75015", "75115"],
		]);
	});

	it("writes them to the work folder, named by district", async () =>
	{
		const { practices, facilities } = await sources();
		const work = join(root, "work", "nested");
		const rpps = join(root, "rpps.txt");
		const finess = join(root, "finess.ndjson");
		writeFileSync(rpps, [
			RPPS_HEADER_LINE,
			rppsLine(),
			rppsLine({ "Identifiant PP": "10000000002", "Code profession": "28" }),
			rppsLine({ "Identifiant PP": "10000000003", "Libellé Voie (coord. structure)": "AUTRE" }),
		].join("\n") + "\n");
		writeFileSync(finess, finessLine() + "\n");

		const written = await writeRequests({ rpps, finess, work });

		assert.deepEqual(written, [requestName(15), requestName(20)]);
		assert.deepEqual(readdirSync(work).sort(), ["request-15.csv", "request-20.csv"]);
		for (const [district, csv] of requestsByDistrict(practices, facilities))
		{
			assert.equal(readFileSync(join(work, requestName(district)), "utf8"), csv);
		}
	});

	it("refuses an address outside Paris", () =>
	{
		const outside = { person: "10000000001", profession: "dentist" as const, street: "1 Rue FICTIVE", postcode: "92000", citycode: "92050" };

		assert.throws(() => requestsByDistrict([outside], []), /92050/);
	});

	it("numbers districts on two digits", () =>
	{
		assert.equal(requestName(1), "request-01.csv");
		assert.equal(requestName(20), "request-20.csv");
	});
});
