import react from "@vitejs/plugin-react";
import { defineConfig, type Plugin } from "vite";

import { brand } from "./src/config/brand.ts";
import { siteAddresses } from "./src/config/site.ts";

// A host may serve the site from a folder, as GitHub Pages does. Ends with a slash.
const base = process.env["SITE_BASE"] || "/";
const site = siteAddresses(base, process.env["SITE_ORIGIN"] || brand.origin);

function brandHtml(): Plugin
{
	return {
		name: "brand-html",
		transformIndexHtml(html: string)
		{
			return html
				.replaceAll("%BRAND_NAME%", brand.name)
				.replaceAll("%BRAND_TAGLINE%", brand.tagline)
				.replaceAll("%BRAND_SUMMARY%", brand.summary)
				.replaceAll("%PREVIEW_ALT%", brand.previewAlt)
				.replaceAll("%PAGE_URL%", site.page)
				.replaceAll("%PREVIEW_URL%", site.preview);
		},
	};
}

export default defineConfig({
	base,
	plugins: [react(), brandHtml()],
});
