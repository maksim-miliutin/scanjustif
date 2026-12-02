import { readQuote } from "../../domain/dental/read.ts";
import type { QuoteEntry } from "../../domain/dental/review.ts";
import { UNCHANGED } from "../../domain/documents/adjust.ts";
import { checkFile, HEAD_BYTES } from "../../domain/documents/files.ts";
import { readingSize } from "../../domain/documents/size.ts";
import type { DocumentPage } from "../../domain/documents/types.ts";
import { decodeImage } from "../../integrations/image/decode.ts";
import { preparePicture } from "../../integrations/image/prepare.ts";
import { resizePicture } from "../../integrations/image/resize.ts";
import { readPicture, TABLE_LAYOUT, type PagesProgress } from "../../integrations/ocr/reader.ts";
import { hasUsableText } from "../../integrations/pdf/lines.ts";
import type { OpenProblem } from "../capture/openDocument.ts";
import type { QuoteProgress, ReadSource } from "./text.ts";
import { firstTable, turnsToTry } from "./turns.ts";

export type QuoteFileProblem = OpenProblem | "failed" | "cancelled" | "no-table" | "no-table-picture";

export type QuoteFileReading =
	| { ok: true; entry: QuoteEntry; lineCount: number; pages: readonly number[]; source: ReadSource }
	| { ok: false; problem: QuoteFileProblem };

// Width in pixels at which a picture is read. Narrower, the engine misses the small
// figures of the table, such as the basket. See docs/DENTAL-QUOTE.md.
const READING_WIDTH = 3000;

/** A page drawn only when its turn comes, so that one picture at a time is kept. */
type Draw = () => Promise<HTMLCanvasElement>;

async function readPictures(
	draws: readonly Draw[],
	report: (progress: PagesProgress) => void,
	signal: AbortSignal,
): Promise<DocumentPage[] | "failed" | "cancelled">
{
	try
	{
		// The engine is large, so it is downloaded only when a picture is to be read.
		const { createOcrWorker } = await import("../../integrations/ocr/load.ts");
		const pages: DocumentPage[] = [];
		for (const [index, draw] of draws.entries())
		{
			const drawn = await draw();
			if (signal.aborted)
			{
				return "cancelled";
			}

			const size = readingSize(drawn.width, drawn.height, READING_WIDTH);
			const picture = resizePicture(drawn, size.width, size.height);
			const page = index + 1;
			const task = readPicture(createOcrWorker, picture, page, (progress) =>
				report({ ...progress, page, pageCount: draws.length }), TABLE_LAYOUT);
			const cancel = () => task.cancel();
			signal.addEventListener("abort", cancel);
			const result = await task.result.finally(() => signal.removeEventListener("abort", cancel));
			if (!result.ok)
			{
				return result.problem;
			}

			pages.push(result.page);
		}

		return pages;
	}
	catch
	{
		return "failed";
	}
}

function tableOf(pages: DocumentPage[] | "failed" | "cancelled", source: ReadSource): QuoteFileReading
{
	if (typeof pages === "string")
	{
		return { ok: false, problem: pages };
	}

	const reading = readQuote(pages);
	if (reading.found)
	{
		return { ok: true, ...reading, source };
	}

	return { ok: false, problem: source === "text" ? "no-table" : "no-table-picture" };
}

/**
 * Reads the photo of a quote on this device. A photo is often taken turned, so when no
 * table is found it is read again turned by a quarter, one way then the other.
 */
export async function readQuotePicture(
	picture: HTMLCanvasElement,
	report: (progress: QuoteProgress) => void,
	signal: AbortSignal,
): Promise<QuoteFileReading>
{
	const turns = turnsToTry(picture.width, picture.height);
	const reading = await firstTable(turns, (each) =>
	{
		const attempt = turns.indexOf(each) + 1;
		const turned = () => Promise.resolve(preparePicture(picture, { ...UNCHANGED, turns: each }));

		return readPictures([turned], (progress) => report({ ...progress, attempt, attempts: turns.length }), signal);
	});
	if (typeof reading === "string")
	{
		return { ok: false, problem: reading === "no-table" ? "no-table-picture" : reading };
	}

	return { ok: true, entry: reading.entry, lineCount: reading.lineCount, pages: reading.pages, source: "picture" };
}

/**
 * Reads a quote on this device: the text of a PDF, or else its pictures, or a photo. Once
 * "signal" is aborted, the engine stops and the answer is "cancelled".
 */
export async function readQuoteFile(
	file: File,
	report: (progress: QuoteProgress) => void,
	signal: AbortSignal,
): Promise<QuoteFileReading>
{
	try
	{
		const head = new Uint8Array(await file.slice(0, HEAD_BYTES).arrayBuffer());
		const check = checkFile(head, file.size);
		if (!check.ok)
		{
			return check;
		}

		if (check.kind !== "pdf")
		{
			const decoding = await decodeImage(file);
			if (!decoding.ok)
			{
				return decoding;
			}

			return await readQuotePicture(decoding.picture, report, signal);
		}

		// PDF.js is large, so it is downloaded only when a PDF is chosen.
		const { loadPdf, renderPage } = await import("../../integrations/pdf/load.ts");
		const opening = await loadPdf(new Uint8Array(await file.arrayBuffer()));
		if (!opening.ok)
		{
			return opening;
		}

		const { document } = opening;
		try
		{
			const pages: DocumentPage[] = [];
			for (let number = 1; number <= document.pageCount; number++)
			{
				pages.push(await document.readPage(number));
			}

			if (pages.some((page) => hasUsableText(page.lines)))
			{
				return tableOf(pages, "text");
			}

			// A scanned quote: each page is read on its picture.
			const draws = pages.map((page) => () => renderPage(document.pdf, page.page, READING_WIDTH));

			const once = (progress: PagesProgress) => report({ ...progress, attempt: 1, attempts: 1 });

			return tableOf(await readPictures(draws, once, signal), "scan");
		}
		finally
		{
			await document.close();
		}
	}
	catch
	{
		return { ok: false, problem: "unreadable" };
	}
}
