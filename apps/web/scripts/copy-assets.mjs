// Copies the files a library downloads while running, so that they come from this site.
import { cpSync, rmSync } from "node:fs";
import { fileURLToPath } from "node:url";

const path = (relative) => fileURLToPath(new URL(`../${relative}`, import.meta.url));

rmSync(path("public/pdfjs"), { recursive: true, force: true });
for (const folder of ["cmaps", "standard_fonts", "wasm"])
{
	cpSync(path(`node_modules/pdfjs-dist/${folder}`), path(`public/pdfjs/${folder}`), { recursive: true });
}
