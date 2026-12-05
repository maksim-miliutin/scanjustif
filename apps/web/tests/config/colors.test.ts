import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";

const css = readFileSync(new URL("../../src/styles.css", import.meta.url), "utf8");
const root = /:root\s*\{([^}]*)\}/.exec(css)?.[1] ?? "";

/** Each colour of the page, as [light, dark]. One value serves both themes. */
const tokens = new Map(
	[...root.matchAll(/--([a-z-]+):\s*(?:light-dark\(\s*(#[0-9a-f]{6})\s*,\s*(#[0-9a-f]{6})\s*\)|(#[0-9a-f]{6}))\s*;/gi)].map(
		([, name, light, dark, both]) => [name, [light ?? both, dark ?? both] as const],
	),
);

function luminance(hex: string): number
{
	const [red, green, blue] = [1, 3, 5].map((at) =>
	{
		const channel = Number.parseInt(hex.slice(at, at + 2), 16) / 255;

		return channel <= 0.040_45 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
	});

	return 0.2126 * red! + 0.7152 * green! + 0.0722 * blue!;
}

/** The contrast ratio of WCAG 2. */
function contrast(first: string, second: string): number
{
	const [light, dark] = [luminance(first), luminance(second)].sort((a, b) => b - a);

	return (light! + 0.05) / (dark! + 0.05);
}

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
		// So are the drawings of the list, over their tile and their filled shapes.
		check("heading", "icon-tile", 3);
		check("heading", "icon-fill", 3);
	});

	it("keep the edge of a field visible", () =>
	{
		for (const surface of ["paper", "desk", "tint", "field"])
		{
			check("line", surface, 3);
		}
	});
});
