import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { after, before, describe, it } from "node:test";

import { chromium, devices, webkit, type Browser, type BrowserContextOptions, type Locator, type Page } from "playwright";

import type { CareFile } from "../src/domain/care/file.ts";
import { addressOf, choiceOf, headOf, type Kind } from "../src/features/choice/documents.ts";
import { THEME_KEY } from "../src/features/theme/theme.ts";

const KINDS: readonly Kind[] = ["dental", "optical", "hearing", "invoice", "care", "receipt"];
import { CARE_FILE, crowdedCareFile } from "../tests/support/care.ts";
import { fictitiousArchive } from "../tests/support/tiles.ts";
import { greyPng, startSite, type Site } from "./support.ts";

const ENGINES = { chromium, webkit };

// Three iPhones: the smallest still sold, the most common size, and the largest.
const TARGETS: readonly { name: string; engine: keyof typeof ENGINES; options: BrowserContextOptions }[] = [
	{ name: "computer, Chromium", engine: "chromium", options: { viewport: { width: 1280, height: 800 } } },
	{ name: "small iPhone (SE), WebKit", engine: "webkit", options: devices["iPhone SE (3rd gen)"] },
	{ name: "iPhone, WebKit", engine: "webkit", options: devices["iPhone 13"] },
	{ name: "large iPhone (16 Pro Max), WebKit", engine: "webkit", options: devices["iPhone 16 Pro Max"] },
	{ name: "Android phone, Chromium", engine: "chromium", options: devices["Pixel 7"] },
];

// E2E_ENGINES=chromium limits the run on a computer without WebKit.
const wanted = (process.env["E2E_ENGINES"] ?? "chromium,webkit").split(",");

// Without a real camera, Chromium shows two moving test pictures.
const FAKE_CAMERAS = ["--use-fake-device-for-media-stream=device-count=2", "--use-fake-ui-for-media-stream"];

const fixture = (name: string) => fileURLToPath(new URL(`../../../fixtures/${name}`, import.meta.url));

let site: Site;

before(async () =>
{
	site = await startSite();
});

after(() => site.close());

/** Whether a request reads a file of this site, or data the page already holds. */
function isLocal(method: string, url: string): boolean
{
	const { protocol, origin } = new URL(url);

	return method === "GET" && (protocol === "blob:" || protocol === "data:" || origin === new URL(site.url).origin);
}

/** What the page kept in the browser, apart from the theme a person chose: the one thing it keeps (docs/PRIVACY.md). */
function storedItems(page: Page)
{
	return page.evaluate(async (theme) => [
		Object.keys(localStorage).filter((key) => key !== theme).length,
		sessionStorage.length,
		document.cookie,
		(await indexedDB.databases()).length,
		(await caches.keys()).length,
	], THEME_KEY);
}

const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });

/** Waits until the focus is on an element with this text: a slow machine draws later. */
async function focusOn(page: Page, text: string)
{
	try
	{
		await page.waitForFunction((wanted) => document.activeElement?.textContent === wanted, text, { timeout: 5000 });
	}
	catch
	{
		assert.fail(`the focus is not on "${text}" but on <${await page.evaluate(() => document.activeElement?.tagName.toLowerCase())}>`);
	}
}

/** The answer beside the form; on a phone, opened from the bar first. */
async function openAnswer(page: Page)
{
	// The document is drawn first: until then there is neither a bar nor an answer.
	await page.locator(".workspace:visible").waitFor();
	const see = button(page, "Voir");
	if (await see.isVisible())
	{
		await see.click();
	}

	return page.locator(".answer:visible");
}

/** Back to the form: on a phone the answer covers it. */
async function closeAnswer(page: Page)
{
	const back = button(page, "Revenir à la saisie");
	if (await back.isVisible())
	{
		await back.click();
	}
}

/** A document of the first screen. The line under its title is not part of its name. */
const documentLink = (page: Page, title: string) => page.getByRole("link", { name: title, exact: true });

/** The way back to the first screen. */
const allDocuments = (page: Page) => page.getByRole("link", { name: "Tous les documents", exact: true });

const ARCHIVE = fictitiousArchive();

/** The map reads its archive of tiles by ranges of bytes, as the library asks. The answer is the bytes asked for, or the whole archive when no range is asked. */
async function serveTiles(page: Page)
{
	await page.route("**/care/region.pmtiles", (route) =>
	{
		const headers = { "Content-Type": "application/octet-stream", "Accept-Ranges": "bytes" };
		const range = /^bytes=(\d+)-(\d*)$/.exec(route.request().headers()["range"] ?? "");
		if (range === null)
		{
			return route.fulfill({ status: 200, headers, body: Buffer.from(ARCHIVE) });
		}

		const start = Number(range[1]);
		const end = Math.min(range[2] === "" ? ARCHIVE.length - 1 : Number(range[2]), ARCHIVE.length - 1);

		return route.fulfill({
			status: 206,
			headers: { ...headers, "Content-Range": `bytes ${start}-${end}/${ARCHIVE.length}` },
			body: Buffer.from(ARCHIVE.subarray(start, end + 1)),
		});
	});
}

/** The care list reads the file the publication writes, and the map the archive of tiles: here, invented ones. */
async function serveCare(page: Page, file: CareFile = CARE_FILE)
{
	await page.route("**/care/care-points.json", (route) => route.fulfill({ json: file }));
	await serveTiles(page);
}

/** Chooses a kind of address among the buttons of the care page. */
async function chooseKind(page: Page, label: string): Promise<void>
{
	await page.getByRole("group", { name: "Que cherchez-vous ?" }).getByRole("radio", { name: label, exact: true }).check();
}

/** The kind of address chosen on the care page, by its words. */
async function kindChosen(page: Page): Promise<string>
{
	return page.getByRole("group", { name: "Que cherchez-vous ?" }).locator("label:has(input:checked)").innerText();
}

const careRows = (page: Page) => page.getByRole("list", { name: "Adresses" }).getByRole("listitem");

const NO_WEBGL = "La carte demande WebGL 2, que ce navigateur n’offre pas : la liste donne les mêmes adresses.";

/** Whether this browser can draw the map. WebKit on a machine without a graphics card may not. */
const canDraw = (page: Page) => page.evaluate(() => document.createElement("canvas").getContext("webgl2") !== null);

/** The map of the care list, once it has drawn this many addresses: said when the drawing is done. */
const mapShows = (page: Page, text: string) => page.getByRole("region", { name: `Carte des adresses, ${text}`, exact: true });

/** What the care list says about how many addresses it found. */
const careCount = (page: Page, text: string) => page.locator(".care .count").getByText(text, { exact: true });

/** The outcome of each check of the result, and whether a mark is drawn beside it. */
async function marks(page: Page)
{
	// What agrees is folded: opened first, so that its marks are drawn.
	await page.locator(".result details").evaluateAll((folds) => folds.forEach((fold) => (fold as HTMLDetailsElement).open = true));

	return page.locator(".result li").evaluateAll((items) =>
		items.map((item) =>
		{
			const mark = getComputedStyle(item, "::before");

			return [item.className, mark.content !== "none" && Number.parseFloat(mark.width) > 0];
		}));
}

async function readOnDevice(page: Page, file: string)
{
	await page.getByLabel("Importer un fichier").setInputFiles(fixture(file));
	await button(page, "Lecture sur cet appareil").click();

	const total = page.getByLabel("Total TTC");
	// A failed reading shows a message instead of the form.
	const failure = page.getByRole("alert");
	await total.or(failure).first().waitFor({ timeout: 120_000 });
	assert.deepEqual(await failure.allTextContents(), []);

	return total;
}

for (const target of TARGETS.filter((candidate) => wanted.includes(candidate.engine)))
{
	describe(target.name, () =>
	{
		let browser: Browser;

		before(async () =>
		{
			browser = await ENGINES[target.engine].launch({ args: target.engine === "chromium" ? FAKE_CAMERAS : [] });
		});

		after(() => browser.close());

		/**
		 * Runs in a clean profile, then checks what left the page and what it kept. A test that
		 * makes a file fail on purpose names its end here, so that no other file can fail unseen.
		 */
		async function visit(run: (page: Page) => Promise<void>, options: BrowserContextOptions = {}, failing: readonly string[] = [])
		{
			const context = await browser.newContext({ ...target.options, locale: "fr-FR", ...options });
			try
			{
				const outside: string[] = [];
				const failed: string[] = [];
				const errors: string[] = [];
				context.on("request", (request) =>
				{
					if (!isLocal(request.method(), request.url()))
					{
						outside.push(`${request.method()} ${request.url()}`);
					}
				});
				context.on("response", (response) =>
				{
					if (response.status() >= 400 && !failing.some((end) => response.url().endsWith(end)))
					{
						failed.push(`${response.status()} ${response.url()}`);
					}
				});
				const page = await context.newPage();
				page.on("pageerror", (error) => errors.push(error.message));
				await page.goto(site.url);

				await run(page);

				assert.deepEqual(errors, [], "the page raised an error");
				assert.deepEqual(failed, [], "a file is missing from the site");
				assert.deepEqual(outside, [], "a request left the site or sent data");
				assert.deepEqual(await storedItems(page), [0, 0, "", 0, 0], "the page kept something in the browser");
			}
			finally
			{
				await context.close();
			}
		}

		it("answers each address with its own page before any script runs", async () =>
		{
			// As a search engine or a messenger reads it: the page as served, no script.
			const context = await browser.newContext({ ...target.options, javaScriptEnabled: false });
			try
			{
				const page = await context.newPage();
				for (const kind of [null, ...KINDS])
				{
					const address = new URL(addressOf(kind, new URL(site.url).pathname), site.url).href;
					const response = await page.goto(address);
					assert.equal(response?.status(), 200, address);
					const head = headOf(kind);
					assert.equal(await page.title(), head.title);
					assert.equal(await page.locator('meta[name="description"]').getAttribute("content"), head.description);
					assert.match(await page.locator('link[rel="canonical"]').getAttribute("href") ?? "", new RegExp(`^https://[^/]+/(.+/)?${kind === null ? "" : `${choiceOf(kind).slug}/`}$`));
					const firsts = await page.locator("h1").allTextContents();
					assert.deepEqual(firsts, [kind === null ? "Que voulez-vous vérifier\u00a0?" : choiceOf(kind).title]);
					const data = JSON.parse(await page.locator('script[type="application/ld+json"]').textContent() ?? "null") as Record<string, unknown>;
					assert.equal(data["@context"], "https://schema.org");
				}
				// Before the width is known, the style keeps the answer beside the form on a computer, the bar on a phone.
				await page.goto(new URL(addressOf("dental", new URL(site.url).pathname), site.url).href);
				const wide = (page.viewportSize()?.width ?? 0) >= 1024;
				assert.equal(await page.locator(".answer").isVisible(), wide);
				assert.equal(await page.locator(".live-bar").isVisible(), !wide);
				// The list links to each page by its address, which a reader without scripts can follow.
				await page.goto(site.url);
				await page.getByRole("link", { name: "Devis d’aides auditives" }).click();
				await page.getByRole("heading", { name: "Devis d’aides auditives", level: 1 }).waitFor();
				assert.equal(new URL(page.url()).pathname, addressOf("hearing", new URL(site.url).pathname));
			}
			finally
			{
				await context.close();
			}
		});

		it("takes over the page drawn at build as it is, without drawing it anew", () => visit(async (page) =>
		{
			// Counts what leaves each page from its first byte, before its script runs.
			await page.addInitScript(() =>
			{
				const removed: string[] = [];
				(window as unknown as { removed: string[] }).removed = removed;
				new MutationObserver((changes) =>
				{
					for (const change of changes)
					{
						change.removedNodes.forEach((node) => removed.push(node.nodeName));
					}
				}).observe(document, { childList: true, subtree: true });
			});
			for (const kind of [null, "dental", "care"] as const)
			{
				await page.goto(new URL(addressOf(kind, new URL(site.url).pathname), site.url).href);
				await page.locator("main .theme").waitFor();
				// A first heading drawn anew would be another element: the one of the page stays.
				assert.ok(!(await page.evaluate(() => (window as unknown as { removed: string[] }).removed)).includes("MAIN"), String(kind));
			}
		}));

		it("lists every page for search engines", () => visit(async (page) =>
		{
			const sitemap = await page.request.get(new URL("sitemap.xml", site.url).href);
			assert.equal(sitemap.status(), 200);
			const addresses = [...(await sitemap.text()).matchAll(/<loc>([^<]*)<\/loc>/g)].map((match) => new URL(match[1]!).pathname);
			assert.deepEqual(addresses, [null, ...KINDS].map((kind) => addressOf(kind, new URL(site.url).pathname)));
			const robots = await page.request.get(new URL("robots.txt", site.url).href);
			assert.match(await robots.text(), /^Sitemap: https:\/\/.+\/sitemap\.xml$/m);
		}));

		it("serves its icons and the preview named for shared links", () => visit(async (page) =>
		{
			const links = page.locator('link[rel="icon"], link[rel="apple-touch-icon"], link[rel="manifest"]');
			assert.equal(await links.count(), 4);
			for (const href of await links.evaluateAll((nodes) => nodes.map((node) => (node as HTMLLinkElement).href)))
			{
				assert.equal((await page.request.get(href)).status(), 200, href);
			}

			// The address is the published one: here only its file is tried.
			const preview = await page.locator('meta[property="og:image"]').getAttribute("content");
			assert.match(preview ?? "", /^https:\/\/[^/]+\/(.+\/)?og-image\.jpg$/);
			assert.equal((await page.request.get(new URL("og-image.jpg", page.url()).href)).status(), 200);
		}));

		it("lists every document on the first screen of a small phone", () => visit(async (page) =>
		{
			for (const title of ["Devis dentaire", "Devis d’optique", "Devis d’aides auditives", "Facture de soins", "Carte des soins, Île-de-France", "Ticket de caisse"])
			{
				const box = await documentLink(page, title).boundingBox();
				assert.ok(box !== null && box.y + box.height <= 640, `${title} is below the first screen`);
			}

			// Under 360 pixels the line under each title gives way; the link still names it to a screen reader.
			assert.ok(await page.locator("#about-dental").isHidden());
			assert.equal(await documentLink(page, "Devis dentaire").getAttribute("aria-describedby"), "about-dental");

			assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= 320), "the page scrolls sideways");
		}, { viewport: { width: 320, height: 640 } }));

		it("follows the theme of the system until the button of the bar turns it, and keeps the choice", () => visit(async (page) =>
		{
			const looks = () => page.evaluate(() => [getComputedStyle(document.documentElement).colorScheme, getComputedStyle(document.documentElement).backgroundColor]);
			const [scheme, ground] = await looks();
			assert.equal(scheme, "light dark");

			await button(page, "Passer au thème sombre").click();
			const [darkScheme, darkGround] = await looks();
			assert.equal(darkScheme, "dark");
			assert.notEqual(darkGround, ground);
			assert.equal(await page.evaluate((key) => localStorage.getItem(key), THEME_KEY), "dark");

			// The next visit opens in the theme chosen, not the one of the system.
			await page.reload();
			assert.deepEqual(await looks(), [darkScheme, darkGround]);
			await button(page, "Passer au thème clair").click();
			assert.equal(await page.evaluate(() => getComputedStyle(document.documentElement).colorScheme), "light");
			assert.equal(await page.evaluate((key) => localStorage.getItem(key), THEME_KEY), "light");
		}, { colorScheme: "light" }));

		it("opens in the dark theme on a system set to dark", () => visit(async (page) =>
		{
			await button(page, "Passer au thème clair").waitFor();
			assert.equal(await page.evaluate((key) => localStorage.getItem(key), THEME_KEY), null);
		}, { colorScheme: "dark" }));

		it("lists the documents in one column, each drawn in its own colour, and opens each page in the colours of the site", () => visit(async (page) =>
		{
			const titles = ["Devis dentaire", "Devis d’optique", "Devis d’aides auditives", "Facture de soins", "Carte des soins, Île-de-France", "Ticket de caisse"];
			const row = (title: string) => page.locator("li", { has: documentLink(page, title) });
			const boxes = [];
			const colours = [];
			for (const title of titles)
			{
				boxes.push(await documentLink(page, title).boundingBox());
				colours.push(await row(title).locator("svg").evaluate((drawing) => getComputedStyle(drawing).stroke));
			}
			// One under the other, on a computer as on a phone.
			for (const [at, box] of boxes.entries())
			{
				assert.ok(box !== null);
				assert.equal(Math.round(box.x), Math.round(boxes[0]!.x), titles[at]);
				assert.ok(at === 0 || box.y > boxes[at - 1]!.y, titles[at]);
			}
			assert.equal(new Set(colours).size, 6, colours.join(", "));

			// The colour of a document is in its drawing only: its page has the titles of the site.
			const ink = (element: Locator) => element.evaluate((node) => [getComputedStyle(node).color, getComputedStyle(node, "::before").content]);
			const first = await ink(page.getByRole("heading", { name: "Que voulez-vous vérifier ?" }));
			await documentLink(page, "Devis d’optique").click();
			const title = page.getByRole("heading", { name: "Devis d’optique", exact: true });
			await title.waitFor();
			assert.deepEqual(await ink(title), first);
		}));

		it("moves the focus to the title of the page it opens, without drawing a frame around it", () => visit(async (page) =>
		{
			// From the keyboard, which is when a browser shows where the focus is.
			const link = documentLink(page, "Devis dentaire");
			await link.focus();
			await page.keyboard.press("Enter");
			const title = page.getByRole("heading", { name: "Devis dentaire", exact: true });
			await title.waitFor();
			assert.equal(await page.evaluate(() => document.activeElement?.textContent), "Devis dentaire");
			assert.equal(await title.evaluate((node) => getComputedStyle(node).outlineStyle), "none");

			await page.goBack();
			const heading = page.getByRole("heading", { name: "Que voulez-vous vérifier ?" });
			await heading.waitFor();
			assert.equal(await heading.evaluate((node) => getComputedStyle(node).outlineStyle), "none");
			// A document of the list still shows it, around its whole row.
			await page.keyboard.press("Tab");
			assert.equal(await page.evaluate(() => document.activeElement?.textContent), "Devis dentaire");
			assert.notEqual(await page.evaluate(() => getComputedStyle(document.activeElement!.closest("li")!).outlineStyle), "none");
		}));

		it("opens a document from the list or its address, and the back button returns to the list", () => visit(async (page) =>
		{
			const focused = () => page.evaluate(() => document.activeElement?.textContent ?? "");
			const head = () => page.evaluate(() => [
				document.title,
				document.querySelector<HTMLMetaElement>('meta[name="description"]')?.content,
				document.querySelector<HTMLLinkElement>('link[rel="canonical"]')?.getAttribute("href"),
				document.querySelector<HTMLMetaElement>('meta[property="og:url"]')?.content,
			]);

			// A link of the site opens its page in place: nothing is loaded again, so nothing typed elsewhere is lost.
			await page.evaluate(() =>
			{
				(window as unknown as { stayed: boolean }).stayed = true;
			});
			await documentLink(page, "Devis dentaire").click();
			await page.getByRole("heading", { name: "Devis dentaire", exact: true, level: 1 }).waitFor();
			assert.equal(await page.evaluate(() => (window as unknown as { stayed?: boolean }).stayed), true, "the page was loaded again");
			assert.equal(new URL(page.url()).pathname, addressOf("dental", new URL(site.url).pathname));
			assert.equal(await focused(), "Devis dentaire");
			const [title, description, canonical, shared] = await head();
			assert.equal(title, headOf("dental").title);
			assert.equal(description, headOf("dental").description);
			// The address of the published site, whatever server the page was opened from.
			const home = await page.evaluate(() => new URL(document.querySelector<HTMLLinkElement>('link[rel="canonical"]')!.href).origin);
			assert.match(home, /^https:\/\//);
			assert.equal(canonical, new URL(addressOf("dental", new URL(site.url).pathname), home).href);
			assert.equal(shared, canonical);

			await page.goBack();
			await page.getByRole("heading", { name: "Que voulez-vous vérifier ?", level: 1 }).waitFor();
			assert.equal(new URL(page.url()).pathname, "/");
			assert.equal(await focused(), "Que voulez-vous vérifier\u00a0?");
			const list = new URL(addressOf(null, new URL(site.url).pathname), home).href;
			assert.deepEqual(await head(), [headOf(null).title, headOf(null).description, list, list]);

			// A shared address opens its document at once, with or without its last slash.
			for (const address of ["facture-de-soins/", "facture-de-soins"])
			{
				await page.goto(new URL(address, site.url).href);
				await page.getByRole("heading", { name: "Facture de soins", exact: true, level: 1 }).waitFor();
			}
			await page.evaluate(() =>
			{
				(window as unknown as { stayed: boolean }).stayed = true;
			});
			await allDocuments(page).click();
			await documentLink(page, "Ticket de caisse").waitFor();
			assert.equal(new URL(page.url()).pathname, "/");
			assert.equal(await page.evaluate(() => (window as unknown as { stayed?: boolean }).stayed), true, "the page was loaded again");
		}));

		it("opens the document of an older link that ends in #, under its own address", () => visit(async (page) =>
		{
			// Opened from elsewhere, as a bookmark or a message would: the page loads anew.
			await page.goto("about:blank");
			await page.goto(new URL("#devis-optique", site.url).href);
			await page.getByRole("heading", { name: "Devis d’optique", exact: true, level: 1 }).waitFor();
			const address = new URL(page.url());
			assert.deepEqual([address.pathname, address.hash], ["/devis-optique/", ""]);
			assert.equal(await page.title(), headOf("optical").title);
			// The list is one step back, as for a page opened from it.
			await allDocuments(page).click();
			await documentLink(page, "Devis d’optique").waitFor();
		}));

		it("names the site in the bar, and gives the title of the page alone the first heading", () => visit(async (page) =>
		{
			const firsts = () => page.locator("h1").allTextContents();
			assert.deepEqual(await firsts(), ["Que voulez-vous vérifier\u00a0?"]);
			await page.getByText("ScanJustif", { exact: true }).first().waitFor();
			await documentLink(page, "Carte des soins, Île-de-France").click();
			await page.getByRole("heading", { name: "Carte des soins, Île-de-France", level: 1 }).waitFor();
			assert.deepEqual(await firsts(), ["Carte des soins, Île-de-France"]);
		}));

		it("shows every way to start a receipt on a small phone", () => visit(async (page) =>
		{
			await documentLink(page, "Ticket de caisse").click();
			const ways = [
				button(page, "Prendre une photo"),
				page.getByText("Choisir un fichier", { exact: true }),
				button(page, "Saisir les informations"),
				button(page, "Essayer avec un exemple"),
			];
			for (const way of ways)
			{
				const box = await way.boundingBox();
				assert.ok(box !== null && box.y + box.height <= 640, `${way} is below the first screen`);
			}

			assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= 320), "the page scrolls sideways");
		}, { viewport: { width: 320, height: 640 } }));

		it("chooses a file with a button in French, by touch or from the keyboard", () => visit(async (page) =>
		{
			await documentLink(page, "Devis dentaire").click();
			await page.getByLabel("Lire un devis (PDF ou photo)").focus();
			let chooser = page.waitForEvent("filechooser");
			await page.keyboard.press("Space");
			await chooser;

			chooser = page.waitForEvent("filechooser");
			// A screen opened before keeps its own, hidden.
			await page.getByText("Choisir un fichier", { exact: true }).filter({ visible: true }).click();
			await (await chooser).setFiles(fixture("devis-fictif.pdf"));
			await page.getByText("3 lignes d’actes lues dans le PDF", { exact: false }).waitFor();
		}));

		it("reads a PDF that holds text and checks the amounts", () => visit(async (page) =>
		{
			await documentLink(page, "Ticket de caisse").click();
			const total = await readOnDevice(page, "ticket-fictif.pdf");
			assert.equal(await total.inputValue(), "24,90");
			assert.equal(await page.getByLabel("Date d’achat").inputValue(), "2026-11-28");
			assert.equal(await page.getByLabel("Devise").inputValue(), "EUR");

			// A value that cannot be read takes the focus, so that it is not lost below the fold.
			await total.fill("abc");
			await button(page, "Vérifier le document").click();
			await page.getByRole("alert").waitFor();
			assert.equal(await page.evaluate(() => document.activeElement?.id), "totalCents");

			await total.fill("24,90");
			await button(page, "Vérifier le document").click();
			await page.locator(".result li.consistent").waitFor();
			assert.deepEqual(await marks(page), [["consistent", true]]);
		}));

		it("reads a photo with the engine served by the site", { timeout: 180_000 }, () => visit(async (page) =>
		{
			await documentLink(page, "Ticket de caisse").click();
			const total = await readOnDevice(page, "ticket-fictif.png");
			assert.equal(await total.inputValue(), "24,90");

			await page.locator("#totalCents-hint").getByRole("button", { name: "Voir sur le document" }).click();
			await page.locator(".picture polygon").waitFor({ state: "attached" });
		}));

		it("opens a photo of 24 megapixels", () => visit(async (page) =>
		{
			await documentLink(page, "Ticket de caisse").click();
			await page.getByLabel("Importer un fichier").setInputFiles({
				name: "photo.png",
				mimeType: "image/png",
				buffer: greyPng(5712, 4284),
			});
			await page.getByRole("heading", { name: "Aperçu du document" }).waitFor();
			await page.waitForFunction(() => (document.querySelector<HTMLCanvasElement>(".picture canvas")?.width ?? 0) > 1000);

			const pixels = await page.evaluate(() =>
			{
				const canvas = document.querySelector<HTMLCanvasElement>(".picture canvas");

				return canvas === null ? 0 : canvas.width * canvas.height;
			});
			assert.ok(pixels > 15_000_000 && pixels <= 16_000_000, `${pixels} pixels kept`);
		}));

		it("answers a dental quote while it is typed", () => visit(async (page) =>
		{
			await documentLink(page, "Devis dentaire").click();
			await button(page, "Remplir avec un exemple").click();
			let answer = await openAnswer(page);
			const above = answer.getByText("Honoraires de 620,00 €, au-dessus de la limite indiquée de 566,50 €.");
			await above.waitFor();
			await closeAnswer(page);

			// A value that cannot be read is flagged and left out of the answer.
			const fee = page.locator("#dental-1-feeCents");
			await fee.fill("abc");
			await page.locator("#dental-1-feeCents-error").waitFor();
			answer = await openAnswer(page);
			await answer.getByText("Une valeur illisible n’est pas prise en compte", { exact: false }).waitFor();
			await closeAnswer(page);

			await fee.fill("550,00");
			await allDocuments(page).click();
			await documentLink(page, "Ticket de caisse").click();
			await button(page, "Saisir les informations").waitFor();
			await allDocuments(page).click();
			await documentLink(page, "Devis dentaire").click();
			assert.equal(await fee.inputValue(), "550,00");

			answer = await openAnswer(page);
			await answer.locator("li.needs-review").first().waitFor();
			assert.equal(await above.count(), 0);
			// Each outcome has its mark beside it: a tick, a question mark or dots.
			const outcomes = await marks(page);
			assert.deepEqual([...new Set(outcomes.map(([outcome]) => outcome))].sort(), ["consistent", "needs-review"]);
			assert.ok(outcomes.every(([, marked]) => marked), JSON.stringify(outcomes));
		}));

		it("offers another dentist when the quote asks something, and opens the care list on the dentists", () => visit(async (page) =>
		{
			await serveCare(page);
			const another = page.getByRole("link", { name: "Trouver un autre dentiste à Paris", exact: true });
			const above = "Honoraires de 620,00 €, au-dessus de la limite indiquée de 566,50 €.";
			const dentists = async () =>
			{
				await careCount(page, "3 adresses.").waitFor();
				assert.equal(await kindChosen(page), "Chirurgiens-dentistes");
				assert.equal(await page.getByLabel("Arrondissement ou commune").inputValue(), "");
				assert.equal(await careRows(page).count(), 3);
			};

			await documentLink(page, "Devis dentaire").click();
			// Nothing is asked of an empty form, so nothing is offered.
			await page.locator(".workspace:visible").waitFor();
			assert.equal(await another.count(), 0);

			await button(page, "Remplir avec un exemple").click();
			let answer = await openAnswer(page);
			await answer.getByText(above).waitFor();
			await answer.getByRole("heading", { name: "Un second avis ?" }).waitFor();
			await answer.getByRole("link", { name: "Trouver un autre dentiste à Paris", exact: true }).click();

			await page.getByRole("heading", { name: "Carte des soins, Île-de-France", exact: true }).waitFor();
			assert.equal(new URL(page.url()).pathname, "/carte-des-soins/");
			await dentists();
			await focusOn(page, "Carte des soins, Île-de-France");

			// The person goes on with another choice; the quote is as it was left, and the link asks again for all the dentists.
			await chooseKind(page, "Opticiens-lunetiers");
			await page.getByLabel("Arrondissement ou commune").selectOption({ label: "11e arrondissement" });
			await careCount(page, "1 adresse.").waitFor();
			await page.goBack();
			await page.getByRole("heading", { name: "Devis dentaire", exact: true }).waitFor();
			answer = await openAnswer(page);
			await answer.getByText(above).waitFor();
			await answer.getByRole("link", { name: "Trouver un autre dentiste à Paris", exact: true }).click();
			await dentists();
		}));

		it("keeps the dental form inside a small phone", () => visit(async (page) =>
		{
			const fits = () => page.evaluate(() => document.documentElement.scrollWidth <= 320);

			await documentLink(page, "Devis dentaire").click();
			await button(page, "Remplir avec un exemple").click();
			assert.ok(await fits(), "the form scrolls sideways");

			await (await openAnswer(page)).locator(".verdict").waitFor();
			await page.locator(".result details").evaluateAll((folds) => folds.forEach((fold) => (fold as HTMLDetailsElement).open = true));
			assert.ok(await fits(), "the result scrolls sideways");
		}, { viewport: { width: 320, height: 640 } }));

		it("answers a health invoice while it is typed", () => visit(async (page) =>
		{
			await documentLink(page, "Facture de soins").click();
			await button(page, "Remplir avec un exemple").click();
			let answer = await openAnswer(page);
			await answer.getByText(
				"Forfait journalier de 115,00\u00a0€, pour un séjour de 4 jours : 92,00\u00a0€ au plus, jour de sortie compris.",
			).waitFor();
			assert.equal(await answer.locator("li.needs-review").count(), 4);
			await answer.getByText("1 ligne n’est reconnue par aucun contrôle", { exact: false }).waitFor();
			await closeAnswer(page);

			// A line is read by its label, and the answer follows the typing.
			const label = page.locator("#invoice-6-label");
			await label.fill("Frais d’archivage");
			answer = await openAnswer(page);
			await answer.getByText("non facturables en plus des soins : frais d’archivage.", { exact: false }).waitFor();
			assert.equal(await answer.locator("li.needs-review").count(), 5);
			await closeAnswer(page);

			// A value that cannot be read is flagged and left out of the answer.
			await page.locator("#invoice-discharge").fill("2026-11-01");
			await page.locator("#invoice-discharge-error").waitFor();
			answer = await openAnswer(page);
			await answer.getByText("Une valeur illisible n’est pas prise en compte", { exact: false }).waitFor();
			await closeAnswer(page);

			// What was typed stays while another document is open.
			await allDocuments(page).click();
			await documentLink(page, "Devis dentaire").click();
			await allDocuments(page).click();
			await documentLink(page, "Facture de soins").click();
			assert.equal(await label.inputValue(), "Frais d’archivage");
		}));

		it("keeps the invoice form inside a small phone", () => visit(async (page) =>
		{
			const fits = () => page.evaluate(() => document.documentElement.scrollWidth <= 320);

			await documentLink(page, "Facture de soins").click();
			await button(page, "Remplir avec un exemple").click();
			assert.ok(await fits(), "the form scrolls sideways");

			await (await openAnswer(page)).locator(".verdict").waitFor();
			await page.locator(".result details").evaluateAll((folds) => folds.forEach((fold) => (fold as HTMLDetailsElement).open = true));
			assert.ok(await fits(), "the result scrolls sideways");
		}, { viewport: { width: 320, height: 640 } }));

		it("answers an optical quote while it is typed", () => visit(async (page) =>
		{
			await documentLink(page, "Devis d’optique").click();
			assert.equal(new URL(page.url()).pathname, "/devis-optique/");
			await (await openAnswer(page)).getByText("Commencez la saisie", { exact: false }).waitFor();
			await closeAnswer(page);

			await button(page, "Remplir avec un exemple").click();
			let answer = await openAnswer(page);
			await answer.getByText("Prix : 105,00\u00a0€. Prix limite de ce verre pour cette correction : 95,00\u00a0€.").waitFor();
			assert.equal(await answer.locator("li.needs-review").count(), 1);
			await closeAnswer(page);

			// The field the question is about is marked in the form, and said to screen readers.
			const price = page.locator("#optical-left-priceCents");
			assert.equal(await page.locator(".field.asks input").evaluateAll((inputs) => inputs.map((input) => input.id)).then(String), "optical-left-priceCents");
			assert.match(await price.getAttribute("aria-describedby") ?? "", /optical-left-priceCents-asks/);
			// At the limit the price is no longer asked about; the subtotal now is.
			await price.fill("95,00");
			assert.equal(await page.locator(".field.asks #optical-left-priceCents").count(), 0);
			assert.equal(await page.locator(".field.asks #optical-subtotalCents").count(), 1);
			await price.fill("105,00");

			// The buttons move the sphere a quarter at a time: at -3,75 the limit of this lens is 105 euros.
			const lower = button(page, "Diminuer la sphère du verre gauche");
			for (let step = 0; step < 3; step += 1)
			{
				await lower.click();
			}

			assert.equal(await page.locator("#optical-left-sphere").inputValue(), "-3,75");
			answer = await openAnswer(page);
			assert.equal(await answer.locator("li.needs-review").count(), 0);
			await closeAnswer(page);
			await page.locator("#optical-left-sphere").fill("-3,00");

			// Without its correction, a lens priced between the limits of its design is not checked.
			await page.locator("#optical-left-sphere").fill("");
			answer = await openAnswer(page);
			await answer.getByText("Pour comparer, saisissez : Sphère.", { exact: false }).waitFor();
			assert.equal(await answer.locator("li.needs-review").count(), 0);
			await closeAnswer(page);

			// An empty offer is asked about, and what was typed in it comes back when unticked.
			const empty = page.getByLabel("Cette partie du devis est vide");
			await empty.check();
			assert.equal(await page.locator("#optical-frameCents").count(), 0);
			answer = await openAnswer(page);
			await answer.getByText("Partie vide : l’opticien doit toujours proposer un équipement 100\u00a0% santé.").waitFor();
			await closeAnswer(page);
			await empty.uncheck();
			assert.equal(await page.locator("#optical-frameCents").inputValue(), "30,00");

			// A power that cannot be read is flagged once its field is left.
			await button(page, "Effacer ce devis").click();
			const cylinder = page.locator("#optical-right-cylinder");
			await cylinder.fill("+0,80");
			assert.equal(await page.locator("#optical-right-cylinder-error").count(), 0);
			await cylinder.press("Tab");
			await page.locator("#optical-right-cylinder-error").waitFor();
			answer = await openAnswer(page);
			await answer.getByText("Une valeur illisible n’est pas prise en compte", { exact: false }).waitFor();
		}));

		it("offers another optician when the quote asks something, and opens the care list on the opticians", () => visit(async (page) =>
		{
			await serveCare(page);
			const name = "Trouver un autre opticien à Paris";
			const offered = (answer: Locator) => answer.getByRole("heading", { name: "Un second avis ?" });
			const opticians = async () =>
			{
				await careCount(page, "1 adresse.").waitFor();
				assert.equal(await kindChosen(page), "Opticiens-lunetiers");
				assert.equal(await page.getByLabel("Arrondissement ou commune").inputValue(), "");
				assert.equal(await careRows(page).count(), 1);
				assert.match(await careRows(page).first().innerText(), /1 opticien-lunetier/);
			};

			await documentLink(page, "Devis d’optique").click();
			// Nothing is asked of an empty form, so nothing is offered.
			await page.locator(".workspace:visible").waitFor();
			assert.equal(await page.getByRole("link", { name, exact: true }).count(), 0);

			await button(page, "Remplir avec un exemple").click();
			let answer = await openAnswer(page);
			await answer.getByText("Prix : 105,00\u00a0€. Prix limite de ce verre pour cette correction : 95,00\u00a0€.").waitFor();
			await offered(answer).waitFor();
			await closeAnswer(page);

			// Once the quote asks nothing, nothing is offered: at -3,75 the limit of this lens is 105 euros.
			const sphere = page.locator("#optical-left-sphere");
			await sphere.fill("-3,75");
			answer = await openAnswer(page);
			assert.equal(await answer.locator("li.needs-review").count(), 0);
			assert.equal(await offered(answer).count(), 0);
			assert.equal(await answer.getByRole("link", { name, exact: true }).count(), 0);
			await closeAnswer(page);

			await sphere.fill("-3,00");
			answer = await openAnswer(page);
			await offered(answer).waitFor();
			await answer.getByRole("link", { name, exact: true }).click();

			await page.getByRole("heading", { name: "Carte des soins, Île-de-France", exact: true }).waitFor();
			assert.equal(new URL(page.url()).pathname, "/carte-des-soins/");
			await opticians();
			await focusOn(page, "Carte des soins, Île-de-France");

			// The person goes on with another choice; the quote is as it was left, and the link asks again for the opticians only.
			await chooseKind(page, "Chirurgiens-dentistes");
			await page.getByLabel("Arrondissement ou commune").selectOption({ label: "20e arrondissement" });
			await page.goBack();
			await page.getByRole("heading", { name: "Devis d’optique", exact: true }).waitFor();
			answer = await openAnswer(page);
			await answer.getByText("Prix : 105,00\u00a0€. Prix limite de ce verre pour cette correction : 95,00\u00a0€.").waitFor();
			await answer.getByRole("link", { name, exact: true }).click();
			await opticians();
		}));

		it("answers a hearing aid quote while it is typed", () => visit(async (page) =>
		{
			await documentLink(page, "Devis d’aides auditives").click();
			assert.equal(new URL(page.url()).pathname, "/devis-auditif/");
			await page.getByRole("heading", { name: "Devis d’aides auditives", exact: true }).waitFor();

			await button(page, "Remplir avec un exemple").click();
			let answer = await openAnswer(page);
			await answer.getByText("Prix : 990,00\u00a0€. Prix limite par oreille à partir de 20 ans : 950,00\u00a0€.").waitFor();
			assert.equal(await answer.locator("li.needs-review").count(), 1);
			await closeAnswer(page);

			// The field the question is about is marked in the form; at the limit the total is asked about instead.
			const price = page.locator("#hearing-left-priceCents");
			assert.equal(await page.locator(".field.asks input").evaluateAll((inputs) => inputs.map((input) => input.id)).then(String), "hearing-left-priceCents");
			await price.fill("950,00");
			assert.equal(await page.locator(".field.asks #hearing-left-priceCents").count(), 0);
			assert.equal(await page.locator(".field.asks #hearing-totalCents").count(), 1);
			await price.fill("990,00");

			// Without the age, a price between both limits is not checked.
			const group = page.locator("#hearing-group");
			await group.selectOption("");
			answer = await openAnswer(page);
			await answer.getByText("Pour comparer, saisissez : Âge du patient.", { exact: false }).waitFor();
			assert.equal(await answer.locator("li.needs-review").count(), 0);
			await closeAnswer(page);
			await group.selectOption("adult");

			// The date of the previous aid is asked for a renewal only, and kept when the choice comes back.
			const fitting = page.locator("#hearing-right-fitting");
			const previous = page.locator("#hearing-right-previous");
			await fitting.selectOption("first");
			assert.equal(await previous.count(), 0);
			await fitting.selectOption("renewal");
			assert.equal(await previous.inputValue(), "2022-10-12");
			await previous.fill("2023-01-10");
			answer = await openAnswer(page);
			await answer.getByText("Précédent appareil le 10/01/2023 : un renouvellement est pris en charge à partir du 10/01/2027.").waitFor();
			await closeAnswer(page);
			assert.equal(await page.locator(".field.asks #hearing-right-previous").count(), 1);

			// An empty offer is asked about, and what was typed in it comes back when unticked.
			const empty = page.getByLabel("Cette partie du devis est vide");
			await empty.check();
			assert.equal(await page.locator("#hearing-right-priceCents").count(), 0);
			answer = await openAnswer(page);
			await answer.getByText("Partie vide : l’audioprothésiste doit toujours proposer une aide auditive 100\u00a0% santé.").waitFor();
			await closeAnswer(page);
			await empty.uncheck();
			assert.equal(await page.locator("#hearing-right-priceCents").inputValue(), "950,00");

			// A price that cannot be read is flagged once its field is left.
			await button(page, "Effacer ce devis").click();
			const right = page.locator("#hearing-right-priceCents");
			await right.fill("neuf cents");
			assert.equal(await page.locator("#hearing-right-priceCents-error").count(), 0);
			await right.press("Tab");
			await page.locator("#hearing-right-priceCents-error").waitFor();
		}));

		it("offers another audiologist when the quote asks something, and opens the care list on the audiologists", () => visit(async (page) =>
		{
			await serveCare(page);
			const name = "Trouver un autre audioprothésiste à Paris";
			const price = "Prix : 990,00\u00a0€. Prix limite par oreille à partir de 20 ans : 950,00\u00a0€.";
			const offered = (answer: Locator) => answer.getByRole("heading", { name: "Un second avis ?" });
			const audiologists = async () =>
			{
				await careCount(page, "1 adresse.").waitFor();
				assert.equal(await kindChosen(page), "Audioprothésistes");
				assert.equal(await page.getByLabel("Arrondissement ou commune").inputValue(), "");
				assert.equal(await careRows(page).count(), 1);
				assert.match(await careRows(page).first().innerText(), /2 audioprothésistes/);
			};

			await documentLink(page, "Devis d’aides auditives").click();
			// Nothing is asked of an empty form, so nothing is offered.
			await page.locator(".workspace:visible").waitFor();
			assert.equal(await page.getByRole("link", { name, exact: true }).count(), 0);

			await button(page, "Remplir avec un exemple").click();
			let answer = await openAnswer(page);
			await answer.getByText(price).waitFor();
			await offered(answer).waitFor();
			await closeAnswer(page);

			// Without the age, a price between both limits is not checked: nothing is asked, so nothing is offered.
			const group = page.locator("#hearing-group");
			await group.selectOption("");
			answer = await openAnswer(page);
			await answer.getByText("Pour comparer, saisissez : Âge du patient.", { exact: false }).waitFor();
			assert.equal(await answer.locator("li.needs-review").count(), 0);
			assert.equal(await offered(answer).count(), 0);
			assert.equal(await answer.getByRole("link", { name, exact: true }).count(), 0);
			await closeAnswer(page);

			await group.selectOption("adult");
			answer = await openAnswer(page);
			await offered(answer).waitFor();
			await answer.getByRole("link", { name, exact: true }).click();

			await page.getByRole("heading", { name: "Carte des soins, Île-de-France", exact: true }).waitFor();
			assert.equal(new URL(page.url()).pathname, "/carte-des-soins/");
			await audiologists();
			await focusOn(page, "Carte des soins, Île-de-France");

			// The person goes on with another choice; the quote is as it was left, and the link asks again for the audiologists only.
			await chooseKind(page, "Opticiens-lunetiers");
			await page.getByLabel("Arrondissement ou commune").selectOption({ label: "11e arrondissement" });
			await page.goBack();
			await page.getByRole("heading", { name: "Devis d’aides auditives", exact: true }).waitFor();
			answer = await openAnswer(page);
			await answer.getByText(price).waitFor();
			await answer.getByRole("link", { name, exact: true }).click();
			await audiologists();
		}));

		it("keeps the hearing aid form inside a small phone", () => visit(async (page) =>
		{
			const fits = () => page.evaluate(() => document.documentElement.scrollWidth <= 320);

			await documentLink(page, "Devis d’aides auditives").click();
			await button(page, "Remplir avec un exemple").click();
			assert.ok(await fits(), "the form scrolls sideways");

			await (await openAnswer(page)).locator(".verdict").waitFor();
			await page.locator(".result details").evaluateAll((folds) => folds.forEach((fold) => (fold as HTMLDetailsElement).open = true));
			assert.ok(await fits(), "the result scrolls sideways");
		}, { viewport: { width: 320, height: 640 } }));

		it("lists the care addresses of Paris and filters them by kind and district", () => visit(async (page) =>
		{
			await serveCare(page);
			await documentLink(page, "Carte des soins, Île-de-France").click();
			await page.getByRole("heading", { name: "Carte des soins, Île-de-France", exact: true }).waitFor();
			assert.equal(new URL(page.url()).pathname, "/carte-des-soins/");
			assert.equal(await page.title(), headOf("care").title);
			await careCount(page, "8 adresses.").waitFor();

			await chooseKind(page, "Chirurgiens-dentistes");
			await careCount(page, "3 adresses.").waitFor();
			assert.deepEqual(await careRows(page).allInnerTexts(), [
				"3 chirurgiens-dentistes\n5 Rue Fictive 75001 Paris",
				"1 chirurgien-dentiste\n2 Rue Imaginaire 75011 Paris",
				"2 chirurgiens-dentistes\n4 Rue Inventée 75020 Paris",
			]);

			await page.getByLabel("Arrondissement ou commune").selectOption({ label: "11e arrondissement" });
			await careCount(page, "1 adresse.").waitFor();
			assert.deepEqual(await careRows(page).allInnerTexts(), ["1 chirurgien-dentiste\n2 Rue Imaginaire 75011 Paris"]);

			await chooseKind(page, "Tous les types");
			await careCount(page, "3 adresses.").waitFor();
			assert.deepEqual(await careRows(page).allInnerTexts(), [
				"1 chirurgien-dentiste\n2 Rue Imaginaire 75011 Paris",
				"1 opticien-lunetier\n8 Rue Imaginaire 75011 Paris",
				"2 audioprothésistes\n9 Rue Imaginaire 75011 Paris",
			]);

			await page.getByLabel("Arrondissement ou commune").selectOption({ label: "1er arrondissement" });
			await chooseKind(page, "Hôpitaux");
			await careCount(page, "1 adresse.").waitFor();
			assert.deepEqual(await careRows(page).allInnerTexts(), ["HOPITAL FICTIF\nCentre hospitalier\n1 Rue Fictive 75001 Paris"]);

			// Clinics are a kind of their own, and say who runs them.
			await page.getByLabel("Arrondissement ou commune").selectOption({ label: "Tous les arrondissements" });
			await chooseKind(page, "Cliniques");
			await careCount(page, "1 adresse.").waitFor();
			assert.deepEqual(await careRows(page).allInnerTexts(), ["CLINIQUE FICTIVE\nÉtablissement de soins chirurgicaux, privé\n6 Rue Inventée 75020 Paris"]);

			await chooseKind(page, "Opticiens-lunetiers");
			await page.getByLabel("Arrondissement ou commune").selectOption({ label: "20e arrondissement" });
			await careCount(page, "Aucune adresse.").waitFor();
			assert.equal(await careRows(page).count(), 0);

			await page.getByText("Données : professionnels au 05/12/2026 (RPPS), établissements au 12/2026 (FINESS).").waitFor();
			await allDocuments(page).click();
			await documentLink(page, "Carte des soins, Île-de-France").waitFor();
		}));

		it("puts the map beside the list on a computer, where it stays in sight, and above the list on a phone", () => visit(async (page) =>
		{
			await serveCare(page);
			await documentLink(page, "Carte des soins, Île-de-France").click();
			await careCount(page, "8 adresses.").waitFor();
			const map = page.locator(".care .map-slot");
			const list = page.getByRole("list", { name: "Adresses" });
			const [where, rows] = [await map.boundingBox(), await list.boundingBox()];
			assert.ok(where !== null && rows !== null);
			// The two columns start at 64rem: 1 024 pixels.
			if (page.viewportSize()!.width < 1024)
			{
				assert.ok(where.y + where.height <= rows.y, "the map is not above the list");
			}
			else
			{
				assert.ok(where.x >= rows.x + rows.width, "the map is not beside the list");
				await page.mouse.wheel(0, 600);
				await page.waitForTimeout(200);
				const still = await map.boundingBox();
				assert.ok(still !== null && still.y >= 0 && still.y < 100, `the map left the screen (${still?.y})`);
			}
		}));

		it("widens the list from Paris to the Grand Paris and to the whole region, and lists the communes by department", () => visit(async (page) =>
		{
			await serveCare(page);
			await documentLink(page, "Carte des soins, Île-de-France").click();
			const place = page.getByLabel("Arrondissement ou commune");
			const zone = (name: string) => page.getByRole("group", { name: "Où ?" }).getByRole("radio", { name, exact: true });

			// Paris first: its districts, and only them.
			assert.equal(await zone("Paris").isChecked(), true);
			await careCount(page, "8 adresses.").waitFor();
			assert.deepEqual(await place.locator("option").allInnerTexts(), ["Tous les arrondissements", "1er arrondissement", "11e arrondissement", "20e arrondissement"]);
			assert.equal(await place.locator("optgroup").count(), 0);

			await zone("Grand Paris").check();
			await careCount(page, "9 adresses.").waitFor();
			assert.deepEqual(await place.locator("optgroup").evaluateAll((groups) => groups.map((group) => group.getAttribute("label"))), ["Paris (75)", "Hauts-de-Seine (92)"]);
			await place.selectOption({ label: "Boulogne-Billancourt" });
			await careCount(page, "1 adresse.").waitFor();
			assert.deepEqual(await careRows(page).allInnerTexts(), ["1 chirurgien-dentiste\n7 Rue Fictive 92100 Boulogne-Billancourt"]);

			// A wider zone starts again from all its communes.
			await zone("Île-de-France").check();
			await careCount(page, "10 adresses.").waitFor();
			assert.equal(await place.inputValue(), "");
			await chooseKind(page, "Opticiens-lunetiers");
			await place.selectOption({ label: "Versailles" });
			await careCount(page, "1 adresse.").waitFor();
			assert.deepEqual(await careRows(page).allInnerTexts(), ["1 opticien-lunetier\n3 Rue Imaginaire 78000 Versailles"]);

			// Back to Paris: the commune of the Yvelines is no longer offered.
			await zone("Paris").check();
			await careCount(page, "1 adresse.").waitFor();
			assert.equal(await place.inputValue(), "");
			assert.equal(await place.getByRole("option", { name: "Versailles" }).count(), 0);
		}));

		it("lists a long answer fifty addresses at a time", () => visit(async (page) =>
		{
			await serveCare(page, crowdedCareFile(120));
			await documentLink(page, "Carte des soins, Île-de-France").click();
			await page.getByLabel("Arrondissement ou commune").selectOption({ label: "14e arrondissement" });
			await careCount(page, "120 adresses.").waitFor();
			assert.equal(await careRows(page).count(), 50);

			await button(page, "Afficher les 50 suivantes").click();
			assert.equal(await careRows(page).count(), 100);
			await button(page, "Afficher les 20 suivantes").click();
			assert.equal(await careRows(page).count(), 120);
			assert.equal(await page.getByRole("button", { name: /Afficher les/ }).count(), 0);

			// A new choice starts the list again from its first addresses.
			await chooseKind(page, "Opticiens-lunetiers");
			await careCount(page, "Aucune adresse.").waitFor();
			await chooseKind(page, "Chirurgiens-dentistes");
			await careCount(page, "120 adresses.").waitFor();
			assert.equal(await careRows(page).count(), 50);
		}));

		it("says when the care addresses are not there, and tries again", () => visit(async (page) =>
		{
			const alert = page.getByRole("alert").getByText("Les adresses ne sont pas disponibles pour le moment.");

			// The site answers with an error, even with a page that reads like the file.
			await page.route("**/care/care-points.json", (route) => route.fulfill({ status: 404, json: CARE_FILE }));
			await documentLink(page, "Carte des soins, Île-de-France").click();
			await alert.waitFor();
			assert.equal(await page.getByRole("group", { name: "Que cherchez-vous ?" }).count(), 0);
			await page.unroute("**/care/care-points.json");

			// The file cannot be fetched.
			await page.route("**/care/care-points.json", (route) => route.abort());
			await button(page, "Réessayer").click();
			await alert.waitFor();
			assert.equal(await page.getByRole("group", { name: "Que cherchez-vous ?" }).count(), 0);

			// The file is there but is not one of points.
			await page.unroute("**/care/care-points.json");
			await page.route("**/care/care-points.json", (route) => route.fulfill({ json: { sources: CARE_FILE.sources, points: 3 } }));
			await button(page, "Réessayer").click();
			await page.getByText("Chargement des adresses…").or(alert).first().waitFor();
			await alert.waitFor();

			await page.unroute("**/care/care-points.json");
			await serveCare(page);
			await button(page, "Réessayer").click();
			await careCount(page, "8 adresses.").waitFor();
			assert.equal(await alert.count(), 0);
		}, {}, ["/care/care-points.json"]));

		it("draws the care addresses on a map of Paris, with its key and its buttons in French", () => visit(async (page) =>
		{
			await serveCare(page);
			await documentLink(page, "Carte des soins, Île-de-France").click();
			if (!(await canDraw(page)))
			{
				// Without WebGL 2 the list stands alone, and says so.
				await page.getByText(NO_WEBGL).waitFor();
				assert.equal(await page.locator(".care-map").count(), 0);

				return;
			}

			await mapShows(page, "8 adresses.").waitFor();
			assert.equal(await page.locator(".care-map canvas").count(), 1);
			assert.deepEqual(await page.locator(".care-map .legend li").allInnerTexts(), [
				"Chirurgiens-dentistes",
				"Opticiens-lunetiers",
				"Audioprothésistes",
				"Hôpitaux",
				"Cliniques",
				"Centres de santé",
			]);
			await button(page, "Zoom avant").waitFor();
			await button(page, "Zoom arrière").waitFor();
			await page.getByText("Un cercle plus grand : plusieurs professionnels à la même adresse.").waitFor();

			// The credit of OpenStreetMap is on the screen, in words, and not behind a button.
			const credit = page.locator(".care-map .maplibregl-ctrl-attrib");
			assert.equal((await credit.innerText()).trim(), "© OpenStreetMap contributors, Protomaps");
			assert.equal(await credit.getByRole("link", { name: "OpenStreetMap", exact: true }).getAttribute("href"), "https://www.openstreetmap.org/copyright");
			assert.equal(await credit.getByRole("link", { name: "Protomaps", exact: true }).getAttribute("href"), "https://protomaps.com");
			assert.equal(await credit.locator("summary:visible, button:visible").count(), 0, "the credit is behind a button");
			assert.ok(await credit.isVisible());
		}));

		it("reads its tiles by ranges from the archive of the site, and the glyphs of French from its fonts", () => visit(async (page) =>
		{
			const archive: string[] = [];
			page.on("request", (request) =>
			{
				if (request.url().endsWith("/care/region.pmtiles"))
				{
					archive.push(request.headers()["range"] ?? "none");
				}
			});
			// The label of the tile of the middle holds the three ranges: letters, the ligature, the apostrophe.
			const glyphs = ["0-255", "256-511", "8192-8447"].map((range) => page.waitForRequest((request) => request.url().endsWith(`/care/fonts/noto-sans-regular/${range}.pbf`)));

			await serveCare(page);
			await documentLink(page, "Carte des soins, Île-de-France").click();
			if (!(await canDraw(page)))
			{
				await page.getByText(NO_WEBGL).waitFor();

				return;
			}

			await mapShows(page, "8 adresses.").waitFor();
			await Promise.all(glyphs);
			assert.ok(archive.length >= 2, `${archive.length} reads of the archive`);
			assert.ok(archive.every((range) => /^bytes=\d+-\d+$/.test(range)), `the archive is read whole: ${archive.join(", ")}`);
			assert.equal(await page.getByText("Le fond de carte n’est pas disponible").count(), 0);
		}));

		it("keeps the points, and says that the basemap is missing, when the archive is missing or is not one", async () =>
		{
			const MISSING = "Le fond de carte n’est pas disponible : les adresses restent affichées.";
			const answers = [
				{ status: 404, contentType: "text/plain", body: "" },
				{ status: 200, contentType: "text/html", body: "<!doctype html><title>Page</title>" },
			];
			for (const answer of answers)
			{
				await visit(async (page) =>
				{
					await serveCare(page);
					await page.route("**/care/region.pmtiles", (route) => route.fulfill(answer));
					await documentLink(page, "Carte des soins, Île-de-France").click();
					if (!(await canDraw(page)))
					{
						await page.getByText(NO_WEBGL).waitFor();

						return;
					}

					await mapShows(page, "8 adresses.").waitFor();
					await page.getByText(MISSING).waitFor();
					assert.equal(await page.locator(".care-map canvas").count(), 1);
					await careCount(page, "8 adresses.").waitFor();
				}, {}, ["/care/region.pmtiles"]);
			}
		});

		it("tells what a point is when it is tapped, and lets go of it with the choice", () => visit(async (page) =>
		{
			const popup = page.locator(".maplibregl-popup-content");
			const frame = page.locator(".care-map .frame");
			const choose = async (kind: string, district: string, shown: string) =>
			{
				await chooseKind(page, kind);
				await page.getByLabel("Arrondissement ou commune").selectOption({ label: district });
				await mapShows(page, shown).waitFor();
			};

			await serveCare(page);
			await documentLink(page, "Carte des soins, Île-de-France").click();
			if (!(await canDraw(page)))
			{
				await page.getByText(NO_WEBGL).waitFor();

				return;
			}

			await mapShows(page, "8 adresses.").waitFor();

			// A single address is brought to the middle of the map: a site, with its name and category.
			await choose("Hôpitaux", "1er arrondissement", "1 adresse.");
			await frame.click();
			await popup.waitFor();
			assert.equal(await popup.locator("strong").innerText(), "HOPITAL FICTIF");
			assert.deepEqual(await popup.locator("span").allInnerTexts(), ["Centre hospitalier", "1 Rue Fictive 75001 Paris"]);

			// A new choice takes the note away.
			await choose("Tous les types", "1er arrondissement", "2 adresses.");
			await popup.waitFor({ state: "detached" });

			// Practitioners: how many, and where, never who.
			await choose("Tous les types", "11e arrondissement", "3 adresses.");
			await choose("Chirurgiens-dentistes", "11e arrondissement", "1 adresse.");
			await frame.click();
			await popup.waitFor();
			assert.equal(await popup.locator("strong").innerText(), "1 chirurgien-dentiste");
			assert.deepEqual(await popup.locator("span").allInnerTexts(), ["2 Rue Imaginaire 75011 Paris"]);
			await button(page, "Fermer").click();
			await popup.waitFor({ state: "detached" });

			// Nothing found, nothing drawn: a tap in the middle of the map finds no point.
			await choose("Tous les types", "11e arrondissement", "3 adresses.");
			await choose("Tous les types", "20e arrondissement", "3 adresses.");
			await choose("Opticiens-lunetiers", "20e arrondissement", "Aucune adresse.");
			await frame.click();
			assert.equal(await popup.count(), 0);
		}));

		it("fetches the map only for the care page, and only for a browser that can draw it", () => visit(async (page) =>
		{
			const fetched = () => page.evaluate(() =>
				performance.getEntriesByType("resource").map((entry) => entry.name).filter((name) => /CareMap|maplibre|\/care\/(region\.pmtiles|fonts\/)/.test(name)));

			await serveCare(page);
			assert.deepEqual(await fetched(), [], "the first screen fetches the map");
			await documentLink(page, "Carte des soins, Île-de-France").click();
			if (await canDraw(page))
			{
				await mapShows(page, "8 adresses.").waitFor();
				assert.ok((await fetched()).length >= 2, "the page and its worker are not fetched");
			}

			// Without WebGL 2 the list stands alone, and the library stays where it is.
			await page.addInitScript(() =>
			{
				const original = HTMLCanvasElement.prototype.getContext;
				HTMLCanvasElement.prototype.getContext = function getContext(this: HTMLCanvasElement, type: string, ...rest: unknown[])
				{
					return type === "webgl2" ? null : Reflect.apply(original, this, [type, ...rest]);
				} as typeof original;
			});
			await page.reload();
			await page.getByText(NO_WEBGL).waitFor();
			await careCount(page, "8 adresses.").waitFor();
			assert.equal(await careRows(page).count(), 8);
			assert.equal(await page.locator(".care-map").count(), 0);
			assert.deepEqual(await fetched(), [], "a browser without WebGL 2 fetches the map");
		}));

		it("keeps the care list inside a small phone", () => visit(async (page) =>
		{
			await serveCare(page, crowdedCareFile(3));
			await documentLink(page, "Carte des soins, Île-de-France").click();
			await careCount(page, "11 adresses.").waitFor();
			const drawn = await canDraw(page);
			if (drawn)
			{
				await mapShows(page, "11 adresses.").waitFor();
				const frame = await page.locator(".care-map .frame").boundingBox();
				assert.ok(frame !== null && frame.x >= 0 && frame.x + frame.width <= 320, "the map is wider than the screen");
			}
			assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= 320), "the list scrolls sideways");

			await page.getByLabel("Arrondissement ou commune").selectOption({ label: "20e arrondissement" });
			await careCount(page, "3 adresses.").waitFor();
			if (drawn)
			{
				await mapShows(page, "3 adresses.").waitFor();
			}

			assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= 320), "the filtered list scrolls sideways");
		}, { viewport: { width: 320, height: 640 } }));

		it("opens the answer over the form on a phone, and closes it with Escape", () => visit(async (page) =>
		{
			await documentLink(page, "Devis d’optique").click();
			await button(page, "Remplir avec un exemple").click();
			await page.locator(".live-bar", { hasText: "Une question à poser" }).waitFor();
			await button(page, "Voir").click();
			const sheet = page.getByRole("dialog", { name: "Points à vérifier" });
			await sheet.waitFor();
			await focusOn(page, "Points à vérifier");

			await page.keyboard.press("Escape");
			await sheet.waitFor({ state: "hidden" });
			await focusOn(page, "Voir");
		}, { viewport: { width: 390, height: 844 } }));

		it("keeps the answer beside the form on a computer", () => visit(async (page) =>
		{
			await documentLink(page, "Devis d’optique").click();
			await button(page, "Remplir avec un exemple").click();
			await page.locator(".answer .verdict-line", { hasText: "Une question à poser" }).waitFor();
			assert.equal(await page.locator(".live-bar").count(), 0);

			const [form, answer] = await Promise.all([page.locator(".optical form").boundingBox(), page.locator(".answer").boundingBox()]);
			assert.ok(form !== null && answer !== null && answer.x >= form.x + form.width, "the answer is not beside the form");
		}, { viewport: { width: 1280, height: 800 } }));

		it("keeps the optical form inside a small phone", () => visit(async (page) =>
		{
			const fits = () => page.evaluate(() => document.documentElement.scrollWidth <= 320);

			await documentLink(page, "Devis d’optique").click();
			await button(page, "Remplir avec un exemple").click();
			assert.ok(await fits(), "the form scrolls sideways");

			await (await openAnswer(page)).locator(".verdict").waitFor();
			await page.locator(".result details").evaluateAll((folds) => folds.forEach((fold) => (fold as HTMLDetailsElement).open = true));
			assert.ok(await fits(), "the result scrolls sideways");
		}, { viewport: { width: 320, height: 640 } }));

		it("fills the dental form from a photo with the engine served by the site", { timeout: 300_000 }, () => visit(async (page) =>
		{
			await documentLink(page, "Devis dentaire").click();
			const input = page.getByLabel("Lire un devis (PDF ou photo)");
			const done = { timeout: 150_000 };

			// No other screen is offered while the engine reads, and a cancelled reading leaves the form as it was.
			await input.setInputFiles(fixture("devis-fictif.png"));
			await button(page, "Annuler").waitFor();
			assert.equal(await allDocuments(page).count(), 0);
			assert.equal(await input.isDisabled(), true);
			await button(page, "Annuler").click();
			await allDocuments(page).waitFor();
			await page.getByRole("status").getByText("Lecture", { exact: false }).waitFor({ state: "detached" });
			assert.equal(await input.isEnabled(), true);
			assert.equal(await page.locator("#dental-1-code").inputValue(), "");

			await input.setInputFiles({ name: "devis.png", mimeType: "image/png", buffer: greyPng(40, 40) });
			await page.getByRole("alert").getByText("n’a pas été reconnu sur l’image", { exact: false }).waitFor(done);

			await input.setInputFiles(fixture("devis-fictif.png"));
			await page.getByText("3 lignes d’actes lues sur la photo", { exact: false }).waitFor(done);
			assert.equal(await page.locator("#dental-1-code").inputValue(), "HBLD491");
			assert.equal(await page.locator("#dental-2-feeCents").inputValue(), "150,00");
			assert.equal(await page.locator("#dental-3-base").inputValue(), "NR");
			assert.equal(await page.locator("#dental-totalRestCents").inputValue(), "724,00");
		}));

		it("reads the photo of a quote taken turned by a quarter", { timeout: 300_000 }, () => visit(async (page) =>
		{
			await documentLink(page, "Devis dentaire").click();
			// Turned a quarter to the left in the page itself, as a phone held upright takes a page lying in width.
			const turned = await page.evaluate(async (data) =>
			{
				const bytes = Uint8Array.from(atob(data), (letter) => letter.charCodeAt(0));
				const image = await createImageBitmap(new Blob([bytes], { type: "image/png" }));
				const canvas = document.createElement("canvas");
				canvas.width = image.height;
				canvas.height = image.width;
				const context = canvas.getContext("2d")!;
				context.translate(0, canvas.height);
				context.rotate(-Math.PI / 2);
				context.drawImage(image, 0, 0);

				return canvas.toDataURL("image/png").split(",")[1]!;
			}, readFileSync(fixture("devis-fictif.png")).toString("base64"));
			await page.getByLabel("Lire un devis (PDF ou photo)").setInputFiles({
				name: "devis-tourne.png",
				mimeType: "image/png",
				buffer: Buffer.from(turned, "base64"),
			});
			await page.getByText("3 lignes d’actes lues sur la photo", { exact: false }).waitFor({ timeout: 150_000 });
			assert.equal(await page.locator("#dental-1-code").inputValue(), "HBLD491");
			assert.equal(await page.locator("#dental-totalRestCents").inputValue(), "724,00");
		}));

		it("fills the dental form from a PDF", () => visit(async (page) =>
		{
			await documentLink(page, "Devis dentaire").click();
			const input = page.getByLabel("Lire un devis (PDF ou photo)");
			await input.setInputFiles(fixture("devis-fictif.pdf"));
			await page.getByText("3 lignes d’actes lues dans le PDF (page 2)", { exact: false }).waitFor();
			assert.equal(await page.locator("#dental-quoteDate").inputValue(), "2026-11-20");
			assert.equal(await page.locator("#dental-1-code").inputValue(), "HBLD491");
			assert.equal(await page.locator("#dental-3-limitCents").inputValue(), "Aucun");
			assert.equal(await page.locator("#dental-totalRestCents").inputValue(), "724,00");

			// Values read from a file give no result until the person has compared them.
			const answer = await openAnswer(page);
			await answer.getByText("Comparez les valeurs lues avec votre devis", { exact: false }).waitFor();
			assert.equal(await answer.locator(".checks").count(), 0);
			await answer.getByRole("button", { name: "J’ai comparé les valeurs", exact: true }).click();
			await answer.locator(".verdict").waitFor();
			await focusOn(page, "Points à vérifier");
		}));

		// WebKit offers no test camera, nor a clipboard to read. On an iPhone these stay checks by hand.
		if (target.engine === "chromium")
		{
			it("puts the questions first, folds what agrees, and copies all the questions at once", () => visit(async (page) =>
			{
				await documentLink(page, "Devis d’optique").click();
				await button(page, "Remplir avec un exemple").click();
				await (await openAnswer(page)).locator(".verdict-line", { hasText: "Une question à poser" }).waitFor();

				const agreed = page.locator(".agreed summary", { hasText: "4 points cohérents" });
				assert.equal(await page.getByText("Prix dans la limite de la classe A.").first().isVisible(), false);
				await agreed.click();
				await page.getByText("Prix dans la limite de la classe A.").first().waitFor();

				await button(page, "Copier les questions").click();
				await page.getByText("Questions copiées.", { exact: false }).waitFor();
				assert.equal(
					await page.evaluate(() => navigator.clipboard.readText()),
					"1. Verre gauche : Dans l’offre 100\u00a0% santé, ce prix dépasse le prix limite. Pouvez-vous le vérifier ?",
				);
			}, { permissions: ["clipboard-read", "clipboard-write"] }));

			it("photographs a quote, and turns the camera off before reading", { timeout: 300_000 }, () => visit(async (page) =>
			{
				const live = () => page.waitForFunction(() =>
					(document.querySelector("video")?.srcObject as MediaStream | null)?.getVideoTracks()[0]?.readyState === "live");
				const track = () => page.evaluateHandle(() =>
					(document.querySelector("video")?.srcObject as MediaStream).getVideoTracks()[0] as MediaStreamTrack);
				await documentLink(page, "Devis dentaire").click();

				// No other screen is offered while the camera is on, and closing it turns it off.
				await button(page, "Photographier le devis").click();
				await live();
				assert.equal(await allDocuments(page).count(), 0);
				// Nor does the back button of the browser leave it running out of sight.
				await page.goBack();
				await page.waitForFunction(() => window.location.pathname === "/devis-dentaire/");
				await button(page, "Fermer la caméra").waitFor();
				await live();
				const closed = await track();
				await button(page, "Fermer la caméra").click();
				await allDocuments(page).waitFor();
				assert.equal(await closed.evaluate((used) => used.readyState), "ended");

				// The test camera shows no quote: the picture is read, and the message says so.
				await button(page, "Photographier le devis").click();
				await live();
				const used = await track();
				await button(page, "Photographier").click();
				assert.equal(await used.evaluate((stopped) => stopped.readyState), "ended");
				await page.getByRole("alert").getByText("n’a pas été reconnu sur l’image", { exact: false }).waitFor({ timeout: 250_000 });
			}, { permissions: ["camera"] }));

			it("takes a photo with the chosen camera, then turns it off", () => visit(async (page) =>
			{
				await documentLink(page, "Ticket de caisse").click();
				await button(page, "Prendre une photo").click();
				const choice = page.getByLabel("Caméra", { exact: true });
				await choice.locator("option").nth(1).waitFor({ state: "attached" });
				const first = await choice.inputValue();
				const ids = await choice.locator("option").evaluateAll((options) =>
					options.map((option) => (option as HTMLOptionElement).value));
				const other = ids.find((id) => id !== first);
				assert.ok(other !== undefined);

				await choice.selectOption(other);
				await page.waitForFunction((id) =>
				{
					const stream = document.querySelector("video")?.srcObject;

					return stream instanceof MediaStream && stream.getVideoTracks()[0]?.getSettings().deviceId === id;
				}, other);
				const track = await page.evaluateHandle(() =>
					(document.querySelector("video")?.srcObject as MediaStream).getVideoTracks()[0] as MediaStreamTrack);

				await button(page, "Photographier").click();
				await page.getByRole("heading", { name: "Aperçu du document" }).waitFor();
				assert.equal(await track.evaluate((used) => used.readyState), "ended");
			}, { permissions: ["camera"] }));
		}
	});
}
