import type { PDFDocumentProxy } from "pdfjs-dist/legacy/build/pdf.mjs";

import { scaleWithinLimit } from "../../domain/documents/size.ts";

/** Draws a page into a new canvas, about "width" pixels wide. */
export async function renderPage(pdf: PDFDocumentProxy, number: number, width: number): Promise<HTMLCanvasElement>
{
	const page = await pdf.getPage(number);
	const natural = page.getViewport({ scale: 1 });
	const viewport = page.getViewport({
		scale: scaleWithinLimit(natural.width, natural.height, width / natural.width),
	});
	const canvas = document.createElement("canvas");
	canvas.width = Math.floor(viewport.width);
	canvas.height = Math.floor(viewport.height);
	await page.render({ canvas, viewport }).promise;

	return canvas;
}
