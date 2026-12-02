/**
 * Full addresses of the site and of its preview image. A link shared in a messenger is
 * read by another server, which needs them whole, unlike the pages of the site itself.
 * Only https is taken: the build stops rather than publish a preview that leads to http.
 */
export function siteAddresses(base: string, origin: string): { page: string; preview: string }
{
	const page = new URL(base, origin);
	if (page.protocol !== "https:")
	{
		throw new Error(`SITE_ORIGIN must start with https://, not ${page.protocol}//`);
	}

	return { page: page.href, preview: new URL("og-image.jpg", page).href };
}
