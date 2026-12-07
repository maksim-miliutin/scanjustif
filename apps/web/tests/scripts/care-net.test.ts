import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { type Fetch, fetchJson, request, retrying, Transient } from "../../scripts/care-net.ts";

/** A `fetch` that answers from a list, one answer for each call, and counts the calls. */
function answers(...list: (Response | Error)[]): { fetch: Fetch; calls: () => number }
{
	let calls = 0;

	return {
		fetch: async () =>
		{
			const next = list[Math.min(calls++, list.length - 1)]!;
			if (next instanceof Error)
			{
				throw next;
			}

			return next.clone();
		},
		calls: () => calls,
	};
}

const json = (value: unknown, status = 200) => new Response(JSON.stringify(value), { status, headers: { "content-type": "application/json" } });

describe("retrying", () =>
{
	it("tries again after a transient failure, with a longer pause each time", async () =>
	{
		const pauses: number[] = [];
		let calls = 0;
		const result = await retrying(async () =>
		{
			if (++calls < 3)
			{
				throw new Transient("busy");
			}

			return "done";
		}, { wait: async (milliseconds) => void pauses.push(milliseconds) });
		assert.equal(result, "done");
		assert.deepEqual(pauses, [2000, 4000]);
	});

	it("gives up after the last try and says the last failure", async () =>
	{
		let calls = 0;
		await assert.rejects(retrying(async () =>
		{
			throw new Transient(`busy ${++calls}`);
		}, { tries: 3, wait: async () => undefined }), /busy 3/);
		assert.equal(calls, 3);
	});

	it("does not try again after another error", async () =>
	{
		let calls = 0;
		await assert.rejects(retrying(async () =>
		{
			calls++;
			throw new Error("bad request");
		}, { wait: async () => undefined }), /bad request/);
		assert.equal(calls, 1);
	});
});

describe("request", () =>
{
	it("returns the answer of a service that agrees", async () =>
	{
		const response = await request(answers(json({ ok: true })).fetch, "https://example.test/", {}, "Service");
		assert.deepEqual(await response.json(), { ok: true });
	});

	it("tells the status and the start of the page of a refusal, which a new try cannot fix", async () =>
	{
		const refusal = new Response("<html>\n  Unknown   parameter columns </html>", { status: 400 });
		await assert.rejects(
			request(answers(refusal).fetch, "https://example.test/", {}, "Geocoder, request-01.csv"),
			(error: unknown) => !(error instanceof Transient) && /Geocoder, request-01\.csv: HTTP 400, <html> Unknown parameter columns <\/html>/.test(String(error)),
		);
	});

	it("takes a busy server, too many requests and a lost connection for failures to try again", async () =>
	{
		for (const response of [new Response("", { status: 503 }), new Response("", { status: 429 }), new TypeError("fetch failed")])
		{
			await assert.rejects(request(answers(response).fetch, "https://example.test/", {}, "Service"), Transient);
		}
	});
});

describe("fetchJson", () =>
{
	it("asks again after a busy answer", async () =>
	{
		const source = answers(new Response("", { status: 502 }), json({ resources: [] }));
		assert.deepEqual(await fetchJson(source.fetch, "https://example.test/", "Dataset", async () => undefined), { resources: [] });
		assert.equal(source.calls(), 2);
	});

	it("takes an answer that is not JSON for a failure, and says so after the last try", async () =>
	{
		const source = answers(new Response("<html>maintenance</html>", { status: 200 }));
		await assert.rejects(fetchJson(source.fetch, "https://example.test/", "Dataset", async () => undefined), /Dataset: the answer is not JSON/);
		assert.equal(source.calls(), 4);
	});
});
