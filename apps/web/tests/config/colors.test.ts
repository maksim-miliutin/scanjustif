import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";

import { contrast } from "../support/contrast.ts";

const css = readFileSync(new URL("../../src/styles.css", import.meta.url), "utf8");
const root = /:root\s*\{([^}]*)\}/.exec(css)?.[1] ?? "";

/** Each colour of the page, as [light, dark]. One value serves both themes. */
const tokens = new Map(
	[...root.matchAll(/--([a-z-]+):\s*(?:light-dark\(\s*(#[0-9a-f]{6})\s*,\s*(#[0-9a-f]{6})\s*\)|(#[0-9a-f]{6}))\s*;/gi)].map(
		([, name, light, dark, both]) => [name, [light ?? both, dark ?? both] as const],
	),
);

function check(foreground: string, background: string, least: number)
{
	const front = tokens.get(foreground);
	const back = tokens.get(background);
	assert.ok(front !== undefined && back !== undefined, `--${foreground} or --${background} is missing`);
	for (const theme of [0, 1])
	{
		const ratio = contrast(front[theme]!, back[theme]!);
		assert.ok(ratio >= least, `--${foreground} on --${background}, ${theme === 0 ? "light" : "dark"}: ${ratio.toFixed(2)}`);
	}
}

describe("colours", () =>
{
	it("keep text readable on every surface, in the light and the dark theme", () =>
	{
		for (const text of ["text", "heading", "muted", "ok", "ask", "skip", "error"])
		{
			check(text, "paper", 4.5);
			check(text, "desk", 4.5);
			check(text, "tint", 4.5);
		}

		check("text", "field", 4.5);
		check("muted", "field", 4.5);
		check("text", "question", 4.5);
		check("text", "mark", 4.5);
		check("on-action", "action", 4.5);
		// The sign of the bar is drawn, not read: 3 to 1 is enough.
		check("bar-sign", "action", 3);
	});

	it("keep the grounds of the dark theme a neutral grey, without the blue of a night sky", () =>
	{
		for (const ground of ["desk", "paper", "tint", "field", "rule"])
		{
			const dark = tokens.get(ground)?.[1];
			assert.ok(dark !== undefined, ground);
			const channels = [1, 3, 5].map((at) => Number.parseInt(dark.slice(at, at + 2), 16));
			assert.ok(Math.max(...channels) - Math.min(...channels) <= 10, `--${ground} is ${dark}`);
		}
	});

	it("give each document its own colour, readable on its tint and on paper", () =>
	{
		const documents = ["dental", "optical", "hearing", "invoice", "care", "receipt"];
		for (const document of documents)
		{
			// The drawing of a document stands on its tint, in the list of the first screen.
			check(document, `${document}-tint`, 4.5);
			check(document, "paper", 4.5);
		}
		// Six colours that are told apart: no two the same, in either theme.
		for (const theme of [0, 1])
		{
			assert.equal(new Set(documents.map((document) => tokens.get(document)![theme]!.toLowerCase())).size, documents.length);
		}
	});

	it("draw each document of the list in its colour", () =>
	{
		for (const document of ["dental", "optical", "hearing", "invoice", "care", "receipt"])
		{
			const rule = new RegExp(`\\[data-document="${document}"\\][^{]*\\{[^}]*--doc:\\s*var\\(--${document}\\);[^}]*--doc-tint:\\s*var\\(--${document}-tint\\);`);
			assert.match(css, rule, document);
		}
	});

	it("keep the edge of a field visible, and the one of a button lighter than it", () =>
	{
		for (const surface of ["paper", "desk", "tint", "field"])
		{
			check("line", surface, 3);
		}
		// A button says what it does in words: its edge only draws it, more quietly than the line of a field.
		for (const theme of [0, 1])
		{
			const edge = tokens.get("edge")?.[theme];
			const line = tokens.get("line")![theme]!;
			const paper = tokens.get("paper")![theme]!;
			assert.ok(edge !== undefined, "--edge is missing");
			assert.ok(contrast(edge, paper) >= 1.5 && contrast(edge, paper) < contrast(line, paper), edge);
		}
	});
});
