import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, describe, it } from "node:test";

import { geocodeRequests } from "../../scripts/care-geocode.ts";
import { geocodingRequest } from "../../src/domain/care/geocode.ts";
import { formOf, serve } from "../support/server.ts";
import { geocoderAnswer } from "./care-files.ts";

const root = mkdtempSync(join(tmpdir(), "care-geocode-"));
after(() => rmSync(root, { recursive: true, force: true }));

let counter = 0;

// One request for each department, of two addresses in one of its communes (a district for Paris).
function folder(departments: string[]): string
{
	const dir = join(root, `case-${++counter}`);
	mkdirSync(dir);
	for (const department of departments)
	{
		const citycode = department === "75" ? "75111" : `${department}001`;
		const postcode = department === "75" ? "75011" : `${department}000`;
		writeFileSync(join(dir, `request-${department}.csv`), geocodingRequest([
			{ street: "3 RUE FICTIVE", postcode, citycode },
			{ street: "4 AVENUE IMAGINAIRE", postcode, citycode },
		]));
	}

	return dir;
}

const wait = async () => undefined;

describe("geocodeRequests", () =>
{
	it("sends each request as the form of the batch geocoder and saves the answers beside them", async () =>
	{
		const forms: { file: string; text: string; columns: string[]; postcode: string; citycode: string }[] = [];
		const server = await serve(async (request, response) =>
		{
			const form = await formOf(request);
			const data = form.get("data") as File;
			const text = await data.text();
			forms.push({
				file: data.name,
				text,
				columns: form.getAll("columns").map(String),
				postcode: String(form.get("postcode")),
				citycode: String(form.get("citycode")),
			});
			response.setHeader("content-type", "text/csv");
			response.end(geocoderAnswer(text));
		});
		try
		{
			const work = folder(["92", "75"]);
			const names = await geocodeRequests({ work, url: `${server.url}/geocodage/search/csv`, wait });
			assert.deepEqual(names, ["answer-75.csv", "answer-92.csv"]);
			assert.deepEqual(readdirSync(work).sort(), ["answer-75.csv", "answer-92.csv", "request-75.csv", "request-92.csv"]);
			assert.deepEqual(server.requests, ["POST /geocodage/search/csv", "POST /geocodage/search/csv"]);
			assert.deepEqual(forms.map((form) => form.file), ["request-75.csv", "request-92.csv"]);
			for (const form of forms)
			{
				assert.deepEqual(form.columns, ["street"]);
				assert.equal(form.postcode, "postcode");
				assert.equal(form.citycode, "citycode");
			}
			assert.equal(forms[0]!.text, readFileSync(join(work, "request-75.csv"), "utf8"));
			assert.equal(readFileSync(join(work, "answer-92.csv"), "utf8"), geocoderAnswer(readFileSync(join(work, "request-92.csv"), "utf8")));
		}
		finally
		{
			await server.close();
		}
	});

	it("asks again after a busy answer or too many requests, with longer pauses", async () =>
	{
		let calls = 0;
		const server = await serve(async (request, response) =>
		{
			const text = await ((await formOf(request)).get("data") as File).text();
			if (++calls <= 2)
			{
				response.statusCode = calls === 1 ? 503 : 429;
				response.end("busy");

				return;
			}

			response.end(geocoderAnswer(text));
		});
		try
		{
			const pauses: number[] = [];
			const work = folder(["93"]);
			await geocodeRequests({ work, url: server.url, wait: async (milliseconds) => void pauses.push(milliseconds) });
			assert.equal(calls, 3);
			assert.deepEqual(pauses, [2000, 4000]);
			assert.ok(readdirSync(work).includes("answer-93.csv"));
		}
		finally
		{
			await server.close();
		}
	});

	it("stops at once on a refusal, with what the service said, and writes no answer", async () =>
	{
		const server = await serve((_request, response) =>
		{
			response.statusCode = 422;
			response.end('{"detail":"unknown column street"}');
		});
		try
		{
			const work = folder(["93", "94"]);
			await assert.rejects(geocodeRequests({ work, url: server.url, wait }), /Geocoder, request-93\.csv: HTTP 422, \{"detail":"unknown column street"\}/);
			assert.equal(server.requests.length, 1);
			assert.deepEqual(readdirSync(work).filter((name) => name.startsWith("answer")), []);
		}
		finally
		{
			await server.close();
		}
	});

	it("gives up when the service stays busy", async () =>
	{
		const server = await serve((_request, response) =>
		{
			response.statusCode = 503;
			response.end("down");
		});
		try
		{
			await assert.rejects(geocodeRequests({ work: folder(["93"]), url: server.url, wait }), /HTTP 503/);
			assert.equal(server.requests.length, 4);
		}
		finally
		{
			await server.close();
		}
	});

	it("does not take a page of the service for an answer", async () =>
	{
		const server = await serve((_request, response) =>
		{
			response.setHeader("content-type", "text/html");
			response.end("<html><body>Service en maintenance</body></html>");
		});
		try
		{
			const work = folder(["93"]);
			await assert.rejects(geocodeRequests({ work, url: server.url, wait }), /request-93\.csv: the answer is not a geocoded CSV \(<html><body>Service en maintenance/);
			assert.deepEqual(readdirSync(work), ["request-93.csv"]);
		}
		finally
		{
			await server.close();
		}
	});

	it("does not take an answer without the columns it needs for one", async () =>
	{
		const server = await serve((_request, response) => void response.end("key,street\n75105 1 rue fictive,1 RUE FICTIVE\n"));
		try
		{
			await assert.rejects(geocodeRequests({ work: folder(["93"]), url: server.url, wait }), /not a geocoded CSV/);
		}
		finally
		{
			await server.close();
		}
	});

	it("stops when there is nothing to send", async () =>
	{
		await assert.rejects(geocodeRequests({ work: folder([]), url: "http://127.0.0.1:9/", wait }), /No request-NN\.csv/);
	});
});
