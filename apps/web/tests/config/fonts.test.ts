import assert from "node:assert/strict";
import { readFileSync, statSync } from "node:fs";
import { describe, it } from "node:test";

const css = readFileSync(new URL("../../src/styles.css", import.meta.url), "utf8");
const faces = [...css.matchAll(/@font-face\s*\{([^}]*)\}/g)].map((found) => found[1] ?? "");

describe("fonts", () =>
{
	it("come from the site itself, each small enough for a phone, with text shown while they load", () =>
	{
		assert.ok(faces.length >= 4, "no font faces");
		assert.doesNotMatch(css, /url\(\s*["']?(https?:)?\/\//);
		for (const face of faces)
		{
			const source = /url\("\.\/(fonts\/[a-z0-9-]+\.woff)"\)/.exec(face)?.[1];
			assert.ok(source !== undefined, face);
			assert.ok(statSync(new URL(`../../src/${source}`, import.meta.url)).size < 80_000, source);
			assert.match(face, /font-display:\s*swap/);
		}
	});

	it("are published with the licence of their family", () =>
	{
		const families = new Set(faces.map((face) => /font-family:\s*"([^"]+)"/.exec(face)?.[1] ?? ""));
		assert.deepEqual([...families].sort(), ["Bitter", "Fira Sans"]);
		for (const family of families)
		{
			const licence = new URL(`../../public/fonts/OFL-${family.toLowerCase().replaceAll(" ", "-")}.txt`, import.meta.url);
			assert.match(readFileSync(licence, "utf8"), /SIL Open Font License, Version 1\.1/, family);
		}
	});
});
