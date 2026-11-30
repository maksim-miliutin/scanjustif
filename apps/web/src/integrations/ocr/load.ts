import { createWorker, OEM } from "tesseract.js";

import type { CreateOcrWorker } from "./reader.ts";

/** Browser entry point: the engine, its core and the French model all come from this site. */
export const createOcrWorker: CreateOcrWorker<HTMLCanvasElement> = ({ onProgress, onError }) =>
{
	// scripts/copy-assets.mjs puts the folder there before a build.
	const folder = new URL(`${import.meta.env.BASE_URL}tesseract/`, document.baseURI).href;

	return createWorker("fra", OEM.LSTM_ONLY, {
		workerPath: `${folder}worker.min.js`,
		corePath: `${folder}core`,
		langPath: `${folder}lang`,
		workerBlobURL: false,
		// Nothing is written to the browser's database.
		cacheMethod: "none",
		gzip: true,
		logger: onProgress,
		errorHandler: onError,
	});
};
