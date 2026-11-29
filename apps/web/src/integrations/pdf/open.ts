import { getDocument, VerbosityLevel, version, type PDFDocumentProxy } from "pdfjs-dist/legacy/build/pdf.mjs";

import { LIMITS } from "../../domain/documents/files.ts";
import type { DocumentPage } from "../../domain/documents/types.ts";
import { linesFromPieces } from "./lines.ts";

export type PdfProblem = "password" | "too-many-pages" | "unreadable";

export type PdfDocument = {
	pageCount: number;
	/** The text stored in the file. A scanned page returns no usable lines. */
	readPage: (number: number) => Promise<DocumentPage>;
	pdf: PDFDocumentProxy;
	close: () => Promise<void>;
};

export type PdfOpening = { ok: true; document: PdfDocument } | { ok: false; problem: PdfProblem };

async function readPage(pdf: PDFDocumentProxy, number: number): Promise<DocumentPage>
{
	const page = await pdf.getPage(number);
	const view = page.getViewport({ scale: 1 });
	const content = await page.getTextContent();
	const pieces = content.items.filter((item) => "str" in item);

	return {
		schemaVersion: 1,
		page: number,
		width: view.width,
		height: view.height,
		source: "pdf-text",
		engineVersion: `pdf.js ${version}`,
		lines: linesFromPieces(pieces, view),
	};
}

/**
 * PDF.js takes ownership of the bytes. "assets" is the URL of the folder holding its fonts,
 * character maps and wasm. Without it, some files are read or drawn incompletely.
 */
export async function openPdf(data: Uint8Array, assets?: string): Promise<PdfOpening>
{
	const task = getDocument({
		data,
		// Library warnings can quote the document, so only real errors are printed.
		verbosity: VerbosityLevel.ERRORS,
		...(assets !== undefined && {
			cMapUrl: `${assets}cmaps/`,
			cMapPacked: true,
			standardFontDataUrl: `${assets}standard_fonts/`,
			wasmUrl: `${assets}wasm/`,
		}),
	});

	try
	{
		const pdf = await task.promise;
		if (pdf.numPages > LIMITS.pdfPages)
		{
			await task.destroy();

			return { ok: false, problem: "too-many-pages" };
		}

		return {
			ok: true,
			document: {
				pageCount: pdf.numPages,
				readPage: (number) => readPage(pdf, number),
				pdf,
				close: () => task.destroy(),
			},
		};
	}
	catch (error)
	{
		await task.destroy();
		const locked = error instanceof Error && error.name === "PasswordException";

		return { ok: false, problem: locked ? "password" : "unreadable" };
	}
}
