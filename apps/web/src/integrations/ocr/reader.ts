import type { DocumentPage, RecognizedLine } from "../../domain/documents/types.ts";
import { linesFromOcr, linesFromWords, type OcrBlock } from "./lines.ts";

export type OcrProgress = { stage: "loading" | "reading"; fraction: number };

/** The progress of one picture among the pages of a document. */
export type PagesProgress = OcrProgress & { page: number; pageCount: number };

export type OcrHooks = {
	onProgress: (message: { status: string; progress: number }) => void;
	onError: () => void;
};

/** The part of a Tesseract.js worker that is used here. */
export type OcrWorker<Picture> = {
	recognize(
		picture: Picture,
		options: Record<string, never>,
		output: { blocks: true },
	): Promise<{ data: { blocks: readonly OcrBlock[] | null; version?: string | null } }>;
	setParameters(parameters: OcrParameters): Promise<unknown>;
	terminate(): Promise<unknown>;
};

/** The settings of the engine that a layout changes. "6" reads the page as one block. */
export type OcrParameters = { tessedit_pageseg_mode?: string };

/** How the engine looks at a picture, and how its answer becomes lines. */
export type OcrLayout = {
	parameters: OcrParameters;
	toLines: (blocks: readonly OcrBlock[] | null, width: number, height: number) => RecognizedLine[];
};

/** A receipt: the engine finds the parts of the page by itself. */
export const TEXT_LAYOUT: OcrLayout = { parameters: {}, toLines: linesFromOcr };

/**
 * A table: read as one block, which keeps small figures alone in their cell, then its rows
 * are joined again from the words.
 */
export const TABLE_LAYOUT: OcrLayout = { parameters: { tessedit_pageseg_mode: "6" }, toLines: linesFromWords };

export type CreateOcrWorker<Picture> = (hooks: OcrHooks) => Promise<OcrWorker<Picture>>;

export type OcrResult = { ok: true; page: DocumentPage } | { ok: false; problem: "cancelled" | "failed" };

export type OcrTask = { result: Promise<OcrResult>; cancel: () => void };

/** Reads one picture with a fresh engine, which is shut down as soon as there is an answer. */
export function readPicture<Picture extends { width: number; height: number }>(
	create: CreateOcrWorker<Picture>,
	picture: Picture,
	page: number,
	report: (progress: OcrProgress) => void,
	layout: OcrLayout = TEXT_LAYOUT,
): OcrTask
{
	let worker: OcrWorker<Picture> | null = null;
	let over = false;
	let finish: (result: OcrResult) => void = () => undefined;
	const result = new Promise<OcrResult>((resolve) =>
	{
		finish = resolve;
	});

	function shutDown(target: OcrWorker<Picture>)
	{
		// Nothing can be done about an engine that refuses to stop.
		target.terminate().catch(() => undefined);
	}

	// The first answer wins.
	function end(answer: OcrResult)
	{
		if (!over)
		{
			over = true;
			if (worker !== null)
			{
				shutDown(worker);
			}

			finish(answer);
		}
	}

	const fail = () => end({ ok: false, problem: "failed" });

	async function run()
	{
		const created = await create({
			onProgress: ({ status, progress }) =>
			{
				if (!over)
				{
					report({ stage: status === "recognizing text" ? "reading" : "loading", fraction: progress });
				}
			},
			// Some loading errors are only reported here, and the promise never settles.
			onError: fail,
		});
		if (over)
		{
			shutDown(created);

			return;
		}

		worker = created;
		if (Object.keys(layout.parameters).length > 0)
		{
			await created.setParameters(layout.parameters);
		}

		const { data } = await created.recognize(picture, {}, { blocks: true });
		end({
			ok: true,
			page: {
				schemaVersion: 1,
				page,
				width: picture.width,
				height: picture.height,
				source: "tesseract",
				engineVersion: data.version ? `Tesseract.js, Tesseract ${data.version}` : "Tesseract.js",
				lines: layout.toLines(data.blocks, picture.width, picture.height),
			},
		});
	}

	run().catch(fail);

	return { result, cancel: () => end({ ok: false, problem: "cancelled" }) };
}
