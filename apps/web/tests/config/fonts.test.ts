import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { describe, it } from "node:test";

const css = readFileSync(new URL("../../src/styles.css", import.meta.url), "utf8");
const faces = [...css.matchAll(/@font-face\s*\{([^}]*)\}/g)].map((found) => found[1] ?? "");

describe("fonts", () =>
{
	it("come from the site itself, each small enough for a phone, with text shown while they load", () =>
	{
		assert.ok(faces.length >= 3, "no font faces");
		assert.doesNotMatch(css, /url\(\s*["']?(https?:)?\/\//);
		for (const face of faces)
		{
			const source = /url\("\.\/(fonts\/[a-z0-9-]+\.woff2)"\) format\("woff2"\)/.exec(face)?.[1];
			assert.ok(source !== undefined, face);
			assert.ok(statSync(new URL(`../../src/${source}`, import.meta.url)).size < 80_000, source);
			assert.match(face, /font-display:\s*swap/);
		}
	});

	it("are the ones the page asks for, and no others are left in the folder", () =>
	{
		const used = new Set(faces.map((face) => /url\("\.\/fonts\/([^"]+)"\)/.exec(face)?.[1]));
		assert.deepEqual(readdirSync(new URL("../../src/fonts/", import.meta.url)).sort(), [...used].sort());
		assert.match(css, /:root\s*\{[^}]*font-family:\s*"Atkinson Hyperlegible Next"/);
	});

	it("are published with the licence of their family", () =>
	{
		const families = new Set(faces.map((face) => /font-family:\s*"([^"]+)"/.exec(face)?.[1] ?? ""));
		// One family for titles, text, fields and figures: drawn to tell 0 from O and 1 from l.
		assert.deepEqual([...families], ["Atkinson Hyperlegible Next"]);
		assert.deepEqual(readdirSync(new URL("../../public/fonts/", import.meta.url)), ["OFL-atkinson-hyperlegible-next.txt"]);
		for (const family of families)
		{
			const licence = new URL(`../../public/fonts/OFL-${family.toLowerCase().replaceAll(" ", "-")}.txt`, import.meta.url);
			assert.match(readFileSync(licence, "utf8"), /SIL Open Font License, Version 1\.1/, family);
		}
	});
});
