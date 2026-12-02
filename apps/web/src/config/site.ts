/**
 * Full addresses of the site and of its preview image. A link shared in a messenger is
 * read by another server, which needs them whole, unlike the pages of the site itself.
 */
export function siteAddresses(base: string, origin: string): { page: string; preview: string }
{
	const page = new URL(base, origin);

	return { page: page.href, preview: new URL("og-image.jpg", page).href };
}
