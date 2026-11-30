import { checkFile, HEAD_BYTES, type FileProblem } from "../../domain/documents/files.ts";
import type { DocumentPage } from "../../domain/documents/types.ts";
import { decodeImage } from "../../integrations/image/decode.ts";
import { hasUsableText } from "../../integrations/pdf/lines.ts";
import type { PdfProblem } from "../../integrations/pdf/open.ts";

export type SourcePage = {
	number: number;
	/** The text stored in the file, or null when there is none worth reading. */
	text: DocumentPage | null;
	/** The page as the user sees it. Line boxes refer to this picture. */
	picture: HTMLCanvasElement;
};

export type SourceDocument = {
	pageCount: number;
	loadPage: (number: number) => Promise<SourcePage>;
	/** Releases the file. Pages already loaded stay usable. */
	close: () => void;
};

export type OpenProblem = FileProblem | PdfProblem | "too-many-pixels";

export type Opening = { ok: true; document: SourceDocument } | { ok: false; problem: OpenProblem };

// Widths in pixels at which a PDF page is drawn. A scanned page is also what gets read.
const SCREEN_WIDTH = 1200;
const READING_WIDTH = 2000;

async function openPdfDocument(file: File): Promise<Opening>
{
	// PDF.js is large, so it is downloaded only when a PDF is chosen.
	const { loadPdf, renderPage } = await import("../../integrations/pdf/load.ts");
	const opening = await loadPdf(new Uint8Array(await file.arrayBuffer()));
	if (!opening.ok)
	{
		return opening;
	}

	const opened = opening.document;

	return {
		ok: true,
		document: {
			pageCount: opened.pageCount,
			async loadPage(number)
			{
				const stored = await opened.readPage(number);
				const text = hasUsableText(stored.lines) ? stored : null;
				const picture = await renderPage(opened.pdf, number, text === null ? READING_WIDTH : SCREEN_WIDTH);

				return { number, text, picture };
			},
			close()
			{
				void opened.close();
			},
		},
	};
}

/** A document made of one picture: an image file or a photo. */
export function pictureDocument(picture: HTMLCanvasElement): SourceDocument
{
	const page = { number: 1, text: null, picture };

	return { pageCount: 1, loadPage: () => Promise.resolve(page), close: () => undefined };
}

async function openImageDocument(file: File): Promise<Opening>
{
	const decoding = await decodeImage(file);

	return decoding.ok ? { ok: true, document: pictureDocument(decoding.picture) } : decoding;
}

/** Everything happens on this device. The file is never uploaded. */
export async function openDocument(file: File): Promise<Opening>
{
	try
	{
		const head = new Uint8Array(await file.slice(0, HEAD_BYTES).arrayBuffer());
		const check = checkFile(head, file.size);
		if (!check.ok)
		{
			return check;
		}

		return await (check.kind === "pdf" ? openPdfDocument(file) : openImageDocument(file));
	}
	catch
	{
		return { ok: false, problem: "unreadable" };
	}
}
