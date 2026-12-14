/**
 * Draws each page of the site at build, so that its address answers with its own head and
 * its whole text before any script runs: for search engines, for links shared in a
 * messenger, and for readers whose browser does not run the page.
 *
 * Usage, after `vite build` and `vite build --ssr src/entry-server.tsx --outDir build-server`:
 *   node scripts/prerender.ts
 *
 * It writes dist/index.html (the list), dist/<document>/index.html for each document,
 * dist/sitemap.xml and dist/robots.txt. The page then takes over the markup in the browser.
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

import { brand } from "../src/config/brand.ts";
import { addressOf, choiceOf, GROUPS, headOf, type Kind } from "../src/features/choice/documents.ts";

/** What a page puts into the shell of the site. */
export type Page = {
	title: string;
	description: string;
	/** The line under a shared link. */
	shared: string;
	/** Its full address on the published site. */
	address: string;
	/** Which page React drew: the name of the document, or "list". The browser takes it over only when it is the page of the address. */
	drawn: string;
	/** What React drew of it. */
	markup: string;
	/** What it says of itself to search engines, as JSON-LD. */
	data: object;
};

const KINDS: readonly Kind[] = GROUPS.flatMap((group) => group.documents.map((document) => document.kind));

function escapeHtml(text: string): string
{
	return text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;");
}

/** Replaces the one tag a pattern finds; a shell without it, or with two, stops the build. */
function replaceOnce(html: string, name: string, pattern: RegExp, by: string): string
{
	const found = html.match(new RegExp(pattern.source, "g")) ?? [];
	if (found.length !== 1)
	{
		throw new Error(`dist/index.html holds ${found.length} ${name} tags, not one: the page cannot be drawn`);
	}

	return html.replace(pattern, () => by);
}

/** The shell of the site (dist/index.html, as Vite wrote it) with the head and the markup of one page. */
export function pageHtml(template: string, page: Page): string
{
	let html = template;
	html = replaceOnce(html, "title", /<title>[^<]*<\/title>/, `<title>${escapeHtml(page.title)}</title>`);
	html = replaceOnce(html, "description", /<meta name="description" content="[^"]*" \/>/, `<meta name="description" content="${escapeHtml(page.description)}" />`);
	html = replaceOnce(html, "canonical", /<link rel="canonical" href="[^"]*" \/>/, `<link rel="canonical" href="${escapeHtml(page.address)}" />`);
	html = replaceOnce(html, "og:url", /<meta property="og:url" content="[^"]*" \/>/, `<meta property="og:url" content="${escapeHtml(page.address)}" />`);
	html = replaceOnce(html, "og:title", /<meta property="og:title" content="[^"]*" \/>/, `<meta property="og:title" content="${escapeHtml(page.title)}" />`);
	html = replaceOnce(html, "og:description", /<meta property="og:description" content="[^"]*" \/>/, `<meta property="og:description" content="${escapeHtml(page.shared)}" />`);
	html = replaceOnce(html, "root", /<div id="root"><\/div>/, `<div id="root" data-page="${escapeHtml(page.drawn)}">${page.markup}</div>`);
	// "<" written as <: no text of the data can close its script.
	const data = JSON.stringify(page.data).replaceAll("<", "\\u003c");

	return replaceOnce(html, "</head>", /<\/head>/, `\t<script type="application/ld+json">${data}</script>\n\t</head>`);
}

/** The page React drew, without the hints it puts before it (the preload of the icon): the browser takes over only the page. */
export function shellOf(markup: string): string
{
	const start = markup.indexOf("<main");
	if (start === -1)
	{
		throw new Error("The page drawn at build has no <main>");
	}

	return markup.slice(start);
}

/**
 * What a page says of itself to search engines: the site and its first screen on the list,
 * one check on the page of a document. Only what the site says of itself: no mark, price,
 * author or count it cannot vouch for.
 */
export function structuredData(kind: Kind | null, address: string, home: string): object
{
	const tool = (name: string, description: string, category: string, at: string) => ({
		"@type": "WebApplication",
		"@id": `${at}#app`,
		name,
		url: at,
		description,
		applicationCategory: category,
		operatingSystem: "Web",
		browserRequirements: "Requires JavaScript",
		inLanguage: "fr-FR",
		isAccessibleForFree: true,
		isPartOf: { "@id": `${home}#website` },
	});
	if (kind === null)
	{
		return {
			"@context": "https://schema.org",
			"@graph": [
				{ "@type": "WebSite", "@id": `${home}#website`, url: home, name: brand.name, description: brand.summary, inLanguage: "fr-FR" },
				tool(brand.name, headOf(null).description, "HealthApplication", home),
			],
		};
	}

	return {
		"@context": "https://schema.org",
		...tool(choiceOf(kind).title, headOf(kind).description, kind === "receipt" ? "FinanceApplication" : "HealthApplication", address),
	};
}

export function sitemapXml(addresses: readonly string[]): string
{
	const entries = addresses.map((address) => `\t<url><loc>${escapeHtml(address)}</loc></url>\n`).join("");

	return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${entries}</urlset>\n`;
}

/** Everything may be read. The host may put its own lines before these (Cloudflare does, for the robots of AI training). */
export function robotsTxt(sitemap: string): string
{
	return `User-agent: *\nAllow: /\n\nSitemap: ${sitemap}\n`;
}

/** Writes every page into dist, from its shell; returns the files written, relative to dist. */
export function prerender(dist: string, render: (kind: Kind | null) => string): string[]
{
	const template = readFileSync(join(dist, "index.html"), "utf8");
	// The full address of the site, which the build wrote into the shell: on scanjustif.org, https://scanjustif.org/.
	const home = /<link rel="canonical" href="([^"]*)"/.exec(template)?.[1];
	if (home === undefined)
	{
		throw new Error("dist/index.html has no canonical address: the pages cannot be drawn");
	}

	const base = new URL(home).pathname;
	const written: string[] = [];
	const addresses: string[] = [];
	for (const kind of [null, ...KINDS])
	{
		const address = new URL(addressOf(kind, base), home).href;
		const head = headOf(kind);
		const html = pageHtml(template, {
			title: head.title,
			description: head.description,
			// The preview image of the site repeats the line of the list: the list keeps it.
			shared: kind === null ? brand.summary : head.description,
			address,
			drawn: kind ?? "list",
			markup: shellOf(render(kind)),
			data: structuredData(kind, address, home),
		});
		const file = kind === null ? "index.html" : `${choiceOf(kind).slug}/index.html`;
		mkdirSync(dirname(join(dist, file)), { recursive: true });
		writeFileSync(join(dist, file), html);
		written.push(file);
		addresses.push(address);
	}

	writeFileSync(join(dist, "sitemap.xml"), sitemapXml(addresses));
	writeFileSync(join(dist, "robots.txt"), robotsTxt(new URL("sitemap.xml", home).href));

	return [...written, "sitemap.xml", "robots.txt"];
}

// Run as a command, not when a test imports it.
if (process.argv[1] !== undefined && fileURLToPath(import.meta.url) === resolve(process.argv[1]))
{
	const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
	const server = (await import(pathToFileURL(join(root, "build-server", "entry-server.js")).href)) as { render: (kind: Kind | null) => string };
	const written = prerender(join(root, "dist"), server.render);
	console.log(`${written.length} files drawn into dist: ${written.join(", ")}`);
}
