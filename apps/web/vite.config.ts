import react from "@vitejs/plugin-react";
import { defineConfig, type Plugin } from "vite";

import { brand } from "./src/config/brand.ts";

function brandHtml(): Plugin
{
	return {
		name: "brand-html",
		transformIndexHtml(html: string)
		{
			return html
				.replaceAll("%BRAND_NAME%", brand.name)
				.replaceAll("%BRAND_TAGLINE%", brand.tagline);
		},
	};
}

export default defineConfig({
	// A host may serve the site from a folder, as GitHub Pages does. Ends with a slash.
	base: process.env["SITE_BASE"] || "/",
	plugins: [react(), brandHtml()],
});
