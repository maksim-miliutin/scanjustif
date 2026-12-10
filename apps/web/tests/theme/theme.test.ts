import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import { runInNewContext } from "node:vm";

import { keepTheme, otherTheme, shownTheme, THEME_KEY, themeOf } from "../../src/features/theme/theme.ts";

const html = readFileSync(new URL("../../index.html", import.meta.url), "utf8");

/** The theme index.html sets before the page is drawn, from what the browser kept under each key. */
function themeSetBy(kept: (key: string) => string | null): string | undefined
{
	const script = /<script>([\s\S]*?)<\/script>/.exec(html)?.[1];
	assert.ok(script !== undefined, "index.html sets no theme before the page is drawn");
	const dataset: { theme?: string } = {};
	runInNewContext(script, { localStorage: { getItem: kept }, document: { documentElement: { dataset } } });

	return dataset.theme;
}

describe("the theme", () =>
{
	it("follows the system until a person chooses", () =>
	{
		assert.equal(shownTheme(null, false), "light");
		assert.equal(shownTheme(null, true), "dark");
		assert.equal(shownTheme("light", true), "light");
		assert.equal(shownTheme("dark", false), "dark");
	});

	it("turns from one theme to the other", () =>
	{
		assert.equal(otherTheme("light"), "dark");
		assert.equal(otherTheme("dark"), "light");
	});

	it("takes only a theme it knows from what was kept", () =>
	{
		assert.equal(themeOf("light"), "light");
		assert.equal(themeOf("dark"), "dark");
		for (const other of [null, undefined, "", "Dark", "auto", "sepia"])
		{
			assert.equal(themeOf(other), null, String(other));
		}
	});

	it("keeps the choice under its own key, and goes on when the browser refuses", () =>
	{
		const kept = new Map<string, string>();
		assert.equal(keepTheme("dark", () => ({ setItem: (key, value) => kept.set(key, value) })), true);
		assert.deepEqual([...kept], [[THEME_KEY, "dark"]]);

		const refusing = () => ({ setItem: () => { throw new Error("QuotaExceededError"); } });
		assert.equal(keepTheme("light", refusing), false);
		// Some browsers refuse to give the storage at all, when the person blocks what sites keep.
		assert.equal(keepTheme("light", () => { throw new Error("SecurityError"); }), false);
	});

	it("is set by the page before it is drawn, from the same key, and only to a theme it knows", () =>
	{
		assert.ok(html.indexOf("<script>") < html.indexOf("<body>"), "the theme is set after the page starts to draw");
		assert.equal(themeSetBy((key) => (key === THEME_KEY ? "dark" : null)), "dark");
		assert.equal(themeSetBy((key) => (key === THEME_KEY ? "light" : null)), "light");
		assert.equal(themeSetBy(() => null), undefined);
		assert.equal(themeSetBy(() => "sepia"), undefined);
		assert.equal(themeSetBy(() => { throw new Error("SecurityError"); }), undefined);
	});
});
