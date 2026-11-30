import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { copyFileSync, mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { after, describe, it } from "node:test";
import { fileURLToPath } from "node:url";

const script = fileURLToPath(new URL("../../scripts/copy-assets.mjs", import.meta.url));
const root = mkdtempSync(join(tmpdir(), "copy-assets-"));

function file(path: string)
{
	const full = join(root, path);
	mkdirSync(dirname(full), { recursive: true });
	writeFileSync(full, "x");
}

// The engine builds for each processor, with and without the older recognition method.
const CORES = [
	"tesseract-core-lstm.wasm.js",
	"tesseract-core-relaxedsimd-lstm.wasm.js",
	"tesseract-core-relaxedsimd.wasm.js",
	"tesseract-core-simd-lstm.wasm.js",
	"tesseract-core-simd.wasm.js",
	"tesseract-core.wasm.js",
];

after(() => rmSync(root, { recursive: true, force: true }));

describe("copy-assets", () =>
{
	it("puts every engine build on the site", () =>
	{
		for (const name of [...CORES, "tesseract-core.wasm", "tesseract-core.js", "index.js", "package.json"])
		{
			file(`node_modules/tesseract.js-core/${name}`);
		}

		for (const folder of ["cmaps", "standard_fonts", "wasm"])
		{
			file(`node_modules/pdfjs-dist/${folder}/any`);
		}

		file("node_modules/tesseract.js/dist/worker.min.js");
		file("node_modules/@tesseract.js-data/fra/4.0.0_best_int/fra.traineddata.gz");
		mkdirSync(join(root, "scripts"));
		copyFileSync(script, join(root, "scripts/copy-assets.mjs"));

		execFileSync(process.execPath, [join(root, "scripts/copy-assets.mjs")]);

		assert.deepEqual(readdirSync(join(root, "public/tesseract/core")).sort(), CORES);
	});
});
