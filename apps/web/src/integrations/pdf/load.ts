import { GlobalWorkerOptions } from "pdfjs-dist/legacy/build/pdf.mjs";
import workerUrl from "pdfjs-dist/legacy/build/pdf.worker.min.mjs?url";

import { openPdf, type PdfOpening } from "./open.ts";

export { renderPage } from "./render.ts";

GlobalWorkerOptions.workerSrc = workerUrl;

/** Browser entry point: the worker and the library's files come from this site. */
export function loadPdf(data: Uint8Array): Promise<PdfOpening>
{
	// scripts/copy-assets.mjs puts the folder there before a build.
	return openPdf(data, new URL(`${import.meta.env.BASE_URL}pdfjs/`, document.baseURI).href);
}
