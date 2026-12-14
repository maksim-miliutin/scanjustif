import { brand } from "../../config/brand.ts";
import { addressOf, headOf, type Kind } from "./documents.ts";

/**
 * Puts the title, the description and the address of a page in the head. Each page is
 * built with its own head (scripts/prerender.ts); this keeps it right when a link of the
 * site opens another page without loading it.
 */
export function applyHead(page: Document, kind: Kind | null, base: string): void
{
	const head = headOf(kind);
	page.title = head.title;
	const canonical = page.querySelector<HTMLLinkElement>('link[rel="canonical"]');
	// The full address keeps the origin of the published site, written into the page at build.
	const address = canonical === null ? null : new URL(addressOf(kind, base), canonical.href).href;
	const values: [string, string | null][] = [
		['meta[name="description"]', head.description],
		['meta[property="og:title"]', head.title],
		// The preview image of the site repeats the top line of the first screen: its line, under a link to the list.
		['meta[property="og:description"]', kind === null ? brand.summary : head.description],
		['meta[property="og:url"]', address],
	];
	for (const [selector, value] of values)
	{
		const meta = page.querySelector<HTMLMetaElement>(selector);
		if (meta !== null && value !== null)
		{
			meta.content = value;
		}
	}
	if (canonical !== null && address !== null)
	{
		canonical.href = address;
	}
}
