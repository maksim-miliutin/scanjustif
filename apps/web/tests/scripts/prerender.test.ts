import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, it } from "node:test";

import { brand } from "../../src/config/brand.ts";
import { addressOf, choiceOf, headOf, type Kind } from "../../src/features/choice/documents.ts";
import { pageHtml, prerender, robotsTxt, shellOf, sitemapXml, structuredData } from "../../scripts/prerender.ts";

/** The head and the root of dist/index.html as Vite writes it, cut to what the build replaces. */
const TEMPLATE = `<!doctype html>
<html lang="fr">
	<head>
		<meta name="description" content="Liste" />
		<link rel="canonical" href="https://example.org/" />
		<meta property="og:title" content="Liste" />
		<meta property="og:description" content="Partagé" />
		<meta property="og:url" content="https://example.org/" />
		<title>Liste</title>
	</head>
	<body>
		<div id="root"></div>
	</body>
</html>
`;

const KINDS: readonly Kind[] = ["dental", "optical", "hearing", "invoice", "care", "receipt"];

/** What one tag of a page says, or null when it is not there. */
function attribute(html: string, pattern: RegExp): string | null
{
	return pattern.exec(html)?.[1] ?? null;
}

const titleOf = (html: string) => attribute(html, /<title>([^<]*)<\/title>/);
const canonicalOf = (html: string) => attribute(html, /<link rel="canonical" href="([^"]*)"/);
const descriptionOf = (html: string) => attribute(html, /<meta name="description" content="([^"]*)"/);
const dataOf = (html: string) => JSON.parse(attribute(html, /<script type="application\/ld\+json">([^<]*)<\/script>/) ?? "null") as Record<string, unknown>;

describe("the pages drawn at build", () =>
{
	it("put the head of the page and its markup into the shell of the site", () =>
	{
		const html = pageHtml(TEMPLATE, {
			title: "Devis & « prix »",
			description: "Ligne \"citée\" <b>",
			shared: "Partagé aussi",
			address: "https://example.org/devis-dentaire/",
			drawn: "dental",
			markup: "<main><h1>Devis dentaire</h1></main>",
			data: { "@type": "WebApplication", name: "</script><b>" },
		});

		assert.equal(titleOf(html), "Devis &amp; « prix »");
		assert.equal(descriptionOf(html), "Ligne &quot;citée&quot; &lt;b&gt;");
		assert.equal(canonicalOf(html), "https://example.org/devis-dentaire/");
		assert.match(html, /<meta property="og:url" content="https:\/\/example.org\/devis-dentaire\/" \/>/);
		assert.match(html, /<meta property="og:title" content="Devis &amp; « prix »" \/>/);
		assert.match(html, /<meta property="og:description" content="Partagé aussi" \/>/);
		assert.match(html, /<div id="root" data-page="dental"><main><h1>Devis dentaire<\/h1><\/main><\/div>/);
		// The data stays inside its script, whatever it says.
		assert.doesNotMatch(html, /<\/script><b>/);
		assert.deepEqual(dataOf(html), { "@type": "WebApplication", name: "</script><b>" });
	});

	it("stops the build rather than publish a page whose shell lacks a tag, or holds it twice", () =>
	{
		const page = { title: "T", description: "D", shared: "S", address: "https://example.org/", drawn: "list", markup: "<main></main>", data: {} };
		assert.throws(() => pageHtml(TEMPLATE.replace(/\s*<link rel="canonical"[^>]*>/, ""), page), /canonical/);
		assert.throws(() => pageHtml(TEMPLATE.replace("<title>Liste</title>", "<title>Liste</title><title>Liste</title>"), page), /title/);
		assert.throws(() => pageHtml(TEMPLATE.replace('<div id="root"></div>', '<div id="root">x</div>'), page), /root/);
	});

	it("keeps of the markup React draws only the page, not the hints it puts before it", () =>
	{
		assert.equal(shellOf('<link rel="preload" as="image" href="/favicon.svg"/><main><p>x</p></main>'), "<main><p>x</p></main>");
		assert.equal(shellOf("<main></main>"), "<main></main>");
		assert.throws(() => shellOf("<div></div>"), /main/);
	});

	it("describes the site on the list, and each check on its page, with only what the site says of itself", () =>
	{
		const home = "https://example.org/";
		const list = structuredData(null, home, home) as { "@graph": Record<string, unknown>[] };
		assert.deepEqual(list["@graph"].map((each) => each["@type"]), ["WebSite", "WebApplication"]);
		assert.equal(list["@graph"][0]?.["url"], home);
		assert.equal(list["@graph"][1]?.["description"], headOf(null).description);

		for (const kind of KINDS)
		{
			const address = `${home}${choiceOf(kind).slug}/`;
			const data = structuredData(kind, address, home) as Record<string, unknown>;
			assert.equal(data["@type"], "WebApplication");
			assert.equal(data["url"], address);
			assert.equal(data["name"], choiceOf(kind).title);
			assert.equal(data["description"], headOf(kind).description);
			assert.equal(data["isAccessibleForFree"], true);
			assert.deepEqual(data["isPartOf"], { "@id": `${home}#website` });
			// No mark, price or count the site cannot vouch for.
			for (const unsaid of ["aggregateRating", "offers", "review", "author"])
			{
				assert.ok(!(unsaid in data), unsaid);
			}
		}
		assert.equal((structuredData("receipt", home, home) as Record<string, unknown>)["applicationCategory"], "FinanceApplication");
		assert.equal((structuredData("dental", home, home) as Record<string, unknown>)["applicationCategory"], "HealthApplication");
	});

	it("lists every page in the sitemap, and points robots to it", () =>
	{
		const xml = sitemapXml(["https://example.org/", "https://example.org/a&b/"]);
		assert.match(xml, /^<\?xml version="1.0" encoding="UTF-8"\?>\n<urlset xmlns="http:\/\/www.sitemaps.org\/schemas\/sitemap\/0.9">/);
		assert.deepEqual([...xml.matchAll(/<loc>([^<]*)<\/loc>/g)].map((match) => match[1]), ["https://example.org/", "https://example.org/a&amp;b/"]);
		assert.equal(robotsTxt("https://example.org/sitemap.xml"), "User-agent: *\nAllow: /\n\nSitemap: https://example.org/sitemap.xml\n");
	});

	it("writes a page for the list and one for each document, under the address of the site", () =>
	{
		const dist = mkdtempSync(join(tmpdir(), "prerender-"));
		try
		{
			// A site served from a folder, as GitHub Pages does for a project.
			const home = "https://example.org/scanjustif/";
			writeFileSync(join(dist, "index.html"), TEMPLATE.replaceAll("https://example.org/", home));
			const drawn: (Kind | null)[] = [];
			const written = prerender(dist, (kind) =>
			{
				drawn.push(kind);

				return `<link rel="preload" href="/x"/><main><h1>${kind ?? "list"}</h1></main>`;
			});

			assert.deepEqual(drawn, [null, ...KINDS]);
			assert.deepEqual(written, ["index.html", ...KINDS.map((kind) => `${choiceOf(kind).slug}/index.html`), "sitemap.xml", "robots.txt"]);
			for (const kind of [null, ...KINDS])
			{
				const html = readFileSync(join(dist, kind === null ? "index.html" : `${choiceOf(kind).slug}/index.html`), "utf8");
				const address = new URL(addressOf(kind, "/scanjustif/"), home).href;
				assert.equal(titleOf(html), headOf(kind).title.replaceAll("&", "&amp;"));
				assert.equal(canonicalOf(html), address);
				assert.match(html, new RegExp(`<div id="root" data-page="${kind ?? "list"}"><main><h1>${kind ?? "list"}</h1></main></div>`));
				assert.equal(dataOf(html)["@context"], "https://schema.org");
			}
			// The list keeps the line its preview image repeats; a document shares its own.
			assert.match(readFileSync(join(dist, "index.html"), "utf8"), new RegExp(`<meta property="og:description" content="${brand.summary}" />`));
			assert.match(readFileSync(join(dist, "devis-dentaire/index.html"), "utf8"), new RegExp(`<meta property="og:description" content="${headOf("dental").description}" />`));

			const sitemap = readFileSync(join(dist, "sitemap.xml"), "utf8");
			assert.deepEqual([...sitemap.matchAll(/<loc>([^<]*)<\/loc>/g)].map((match) => match[1]), [null, ...KINDS].map((kind) => new URL(addressOf(kind, "/scanjustif/"), home).href));
			assert.equal(readFileSync(join(dist, "robots.txt"), "utf8"), robotsTxt(`${home}sitemap.xml`));
		}
		finally
		{
			rmSync(dist, { recursive: true, force: true });
		}
	});
});
