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

	it("give each document its own colour, readable on its tint and on paper", () =>
	{
		const documents = ["dental", "optical", "hearing", "invoice", "care", "receipt"];
		for (const document of documents)
		{
			check(document, `${document}-tint`, 4.5);
			check(document, "paper", 4.5);
			// The answer of a document stands on its tint, with its signs and their words.
			for (const text of ["text", "heading", "muted", "ok", "ask", "skip", "error"])
			{
				check(text, `${document}-tint`, 4.5);
			}
		}
		// Six colours that are told apart: no two the same, in either theme.
		for (const theme of [0, 1])
		{
			assert.equal(new Set(documents.map((document) => tokens.get(document)![theme]!.toLowerCase())).size, documents.length);
		}
	});

	it("dress each document of the list and each page of a document in its colour", () =>
	{
		for (const document of ["dental", "optical", "hearing", "invoice", "care", "receipt"])
		{
			const rule = new RegExp(`\\[data-document="${document}"\\][^{]*\\{[^}]*--doc:\\s*var\\(--${document}\\);[^}]*--doc-tint:\\s*var\\(--${document}-tint\\);`);
			assert.match(css, rule, document);
		}
	});

	it("keep the edge of a field visible", () =>
	{
		for (const surface of ["paper", "desk", "tint", "field"])
		{
			check("line", surface, 3);
		}
	});
});
