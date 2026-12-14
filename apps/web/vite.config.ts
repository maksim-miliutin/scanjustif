import react from "@vitejs/plugin-react";
import { defineConfig, type Plugin } from "vite";

import { brand } from "./src/config/brand.ts";
import { headOf } from "./src/features/choice/documents.ts";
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
				.replaceAll("%PAGE_TITLE%", headOf(null).title)
				.replaceAll("%PAGE_DESCRIPTION%", headOf(null).description)
				.replaceAll("%BRAND_SUMMARY%", brand.summary)
				.replaceAll("%PREVIEW_ALT%", brand.previewAlt)
				.replaceAll("%PAGE_URL%", site.page)
				.replaceAll("%PREVIEW_URL%", site.preview);
		},
	};
}

export default defineConfig(({ isSsrBuild }) => ({
	base,
	plugins: [react(), brandHtml()],
	// The bundle that draws the pages at build (scripts/prerender.ts) needs no copy of the public files.
	build: { copyPublicDir: !isSsrBuild },
}));
