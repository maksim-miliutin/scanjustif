import assert from "node:assert/strict";
import { describe, it } from "node:test";

import type { OcrBlock } from "../../src/integrations/ocr/lines.ts";
import { readPicture, TABLE_LAYOUT, type OcrHooks, type OcrLayout, type OcrProgress, type OcrWorker } from "../../src/integrations/ocr/reader.ts";

type Picture = { width: number; height: number };

function deferred<T>()
{
	let resolve: (value: T) => void = () => undefined;
	let reject: (error: Error) => void = () => undefined;
	const promise = new Promise<T>((yes, no) =>
	{
		resolve = yes;
		reject = no;
	});

	return { promise, resolve, reject };
}

/** Lets pending promise callbacks run. */
const settle = () => new Promise((resolve) => setImmediate(resolve));

function engine(layout?: OcrLayout)
{
	const created = deferred<OcrWorker<Picture>>();
	const recognized = deferred<Awaited<ReturnType<OcrWorker<Picture>["recognize"]>>>();
	const calls: unknown[][] = [];
	const settings: unknown[] = [];
	let terminated = 0;
	let hooks: OcrHooks | null = null;
	const worker: OcrWorker<Picture> = {
		recognize(...parameters)
		{
			calls.push(parameters);

			return recognized.promise;
		},
		setParameters(parameters)
		{
			settings.push(parameters);

			return Promise.resolve();
		},
		terminate()
		{
			terminated += 1;

			return Promise.resolve();
		},
	};
	const progress: OcrProgress[] = [];
	const picture = { width: 500, height: 1000 };
	const task = readPicture(
		(given: OcrHooks) =>
		{
			hooks = given;

			return created.promise;
		},
		picture,
		3,
		(step) => progress.push(step),
		layout,
	);

	return {
		task,
		picture,
		calls,
		settings,
		progress,
		recognized,
		created,
		terminated: () => terminated,
		hooks: () => hooks as unknown as OcrHooks,
		async start()
		{
			created.resolve(worker);
			await settle();
		},
		async answer(text: string)
		{
			const bbox = { x0: 50, y0: 100, x1: 250, y1: 120 };
			await this.answerBlocks([{ paragraphs: [{ lines: [{ text, confidence: 90, bbox }] }] }]);
		},
		async answerBlocks(blocks: OcrBlock[])
		{
			recognized.resolve({ data: { blocks, version: "5.9" } });
			await settle();
		},
	};
}

describe("readPicture", () =>
{
	it("returns the picture's lines as a page, then shuts the engine down", async () =>
	{
		const run = engine();
		await run.start();
		await run.answer("TOTAL TTC 24,90\n");
		const result = await run.task.result;

		assert.ok(result.ok);
		const { lines, ...page } = result.page;
		assert.deepEqual(page, {
			schemaVersion: 1,
			page: 3,
			width: 500,
			height: 1000,
			source: "tesseract",
			engineVersion: "Tesseract.js, Tesseract 5.9",
		});
		assert.deepEqual(lines.map((line) => line.text), ["TOTAL TTC 24,90"]);
		assert.deepEqual(run.calls, [[run.picture, {}, { blocks: true }]]);
		assert.deepEqual(run.settings, []);
		assert.equal(run.terminated(), 1);
	});

	it("reads a table as one block, and joins its rows again from the words", async () =>
	{
		const run = engine(TABLE_LAYOUT);
		await run.start();
		const word = (text: string, x0: number) => ({ text, confidence: 90, bbox: { x0, y0: 100, x1: x0 + 60, y1: 120 } });
		const column = (text: string, x0: number) =>
			({ paragraphs: [{ lines: [{ text, confidence: 90, bbox: word(text, x0).bbox, words: [word(text, x0)] }] }] });
		await run.answerBlocks([column("HBLD491", 50), column("620,00", 400)]);
		const result = await run.task.result;

		assert.ok(result.ok);
		assert.deepEqual(result.page.lines.map((line) => line.text), ["HBLD491 620,00"]);
		assert.deepEqual(run.settings, [{ tessedit_pageseg_mode: "6" }]);
	});

	it("tells loading from reading", async () =>
	{
		const run = engine();
		run.hooks().onProgress({ status: "loading language traineddata", progress: 0.5 });
		await run.start();
		run.hooks().onProgress({ status: "recognizing text", progress: 0.25 });

		assert.deepEqual(run.progress, [
			{ stage: "loading", fraction: 0.5 },
			{ stage: "reading", fraction: 0.25 },
		]);
	});

	it("answers a cancel at once and shuts down an engine that arrives later", async () =>
	{
		const run = engine();
		run.task.cancel();

		assert.deepEqual(await run.task.result, { ok: false, problem: "cancelled" });
		await run.start();
		assert.equal(run.terminated(), 1);
		assert.equal(run.calls.length, 0);
	});

	it("shuts the engine down when cancelled while reading, and stays silent after", async () =>
	{
		const run = engine();
		await run.start();
		run.task.cancel();
		run.hooks().onProgress({ status: "recognizing text", progress: 0.9 });
		await run.answer("TOTAL TTC 24,90");

		assert.deepEqual(await run.task.result, { ok: false, problem: "cancelled" });
		assert.equal(run.terminated(), 1);
		assert.deepEqual(run.progress, []);
	});

	it("reports an engine that cannot start", async () =>
	{
		const run = engine();
		run.created.reject(new Error("no core"));

		assert.deepEqual(await run.task.result, { ok: false, problem: "failed" });
	});

	it("reports a failed reading and shuts the engine down", async () =>
	{
		const run = engine();
		await run.start();
		run.recognized.reject(new Error("bad picture"));

		assert.deepEqual(await run.task.result, { ok: false, problem: "failed" });
		assert.equal(run.terminated(), 1);
	});

	it("does not wait for an engine that reports an error while starting", async () =>
	{
		const run = engine();
		run.hooks().onError();

		assert.deepEqual(await run.task.result, { ok: false, problem: "failed" });
		await run.start();
		assert.equal(run.terminated(), 1);
	});
});
