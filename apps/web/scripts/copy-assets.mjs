// Copies the files a library downloads while running, so that they come from this site.
import { cpSync, readdirSync, rmSync } from "node:fs";
import { fileURLToPath } from "node:url";

const path = (relative) => fileURLToPath(new URL(`../${relative}`, import.meta.url));

function copy(from, to)
{
	cpSync(path(`node_modules/${from}`), path(`public/${to}`), { recursive: true });
}

rmSync(path("public/pdfjs"), { recursive: true, force: true });
rmSync(path("public/tesseract"), { recursive: true, force: true });

for (const folder of ["cmaps", "standard_fonts", "wasm"])
{
	copy(`pdfjs-dist/${folder}`, `pdfjs/${folder}`);
}

copy("tesseract.js/dist/worker.min.js", "tesseract/worker.min.js");
copy("@tesseract.js-data/fra/4.0.0_best_int/fra.traineddata.gz", "tesseract/lang/fra.traineddata.gz");

// The engine picks one of these to suit the processor and the recognition method.
// A missing one shows only in a browser that asks for it, so all of them are copied.
const cores = readdirSync(path("node_modules/tesseract.js-core")).filter((name) => /^tesseract-core.*\.wasm\.js$/.test(name));
if (cores.length === 0)
{
	throw new Error("No Tesseract core files found in node_modules/tesseract.js-core");
}

for (const name of cores)
{
	copy(`tesseract.js-core/${name}`, `tesseract/core/${name}`);
}
