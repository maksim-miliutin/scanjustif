import { readdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";

import { answerName } from "./care-build.ts";
import { type Fetch, request, retrying, type Wait } from "./care-net.ts";

/**
 * The batch geocoder of the Géoplateforme. The form is the one of Addok, the engine under
 * the service: the file in `data`, the column that holds the street in `columns`, and the
 * columns of the postcode and of the INSEE code, which keep an answer inside its district or commune.
 * The limits (UTF-8, under 50 MB or 200,000 lines, 50 requests a second from one address)
 * are far above one department: a few thousand lines, sent one after the other.
 * https://cartes.gouv.fr/aide/fr/guides-utilisateur/utiliser-les-services-de-la-geoplateforme/geocodage/
 */
export const GEOCODER_URL = "https://data.geopf.fr/geocodage/search/csv";

const REQUEST = /^request-(\d{2})\.csv$/;

/** The first line of an answer says whether it is the geocoder's: it repeats the request and adds the result_* columns. */
function isAnswer(csv: string): boolean
{
	const header = csv.replace(/^﻿/, "").split(/\r?\n/, 1)[0] ?? "";

	return ["key", "latitude", "longitude", "result_score"].every((name) => header.split(",").includes(name));
}

export type GeocodeOptions = {
	/** The folder of request-NN.csv, where answer-NN.csv are written. */
	work: string;
	url?: string;
	fetch?: Fetch;
	wait?: Wait;
};

/** Sends each request-NN.csv of the folder to the geocoder and saves its answer as answer-NN.csv. Returns the names written. */
export async function geocodeRequests(options: GeocodeOptions): Promise<string[]>
{
	const { work, url = GEOCODER_URL, fetch: fetcher = globalThis.fetch, wait } = options;
	const requests = (await readdir(work)).filter((name) => REQUEST.test(name)).sort();
	if (requests.length === 0)
	{
		throw new Error(`No request-NN.csv in ${work}: write the requests first`);
	}

	const written: string[] = [];
	for (const name of requests)
	{
		const csv = await readFile(join(work, name), "utf8");
		const answer = await retrying(async () =>
		{
			const form = new FormData();
			form.append("data", new Blob([csv], { type: "text/csv" }), name);
			form.append("columns", "street");
			form.append("postcode", "postcode");
			form.append("citycode", "citycode");

			return (await request(fetcher, url, { method: "POST", body: form }, `Geocoder, ${name}`)).text();
		}, { wait });

		if (!isAnswer(answer))
		{
			throw new Error(`Geocoder, ${name}: the answer is not a geocoded CSV (${answer.replace(/\s+/g, " ").trim().slice(0, 200)})`);
		}

		const target = answerName(REQUEST.exec(name)![1]!);
		await writeFile(join(work, target), answer);
		written.push(target);
	}

	return written;
}
