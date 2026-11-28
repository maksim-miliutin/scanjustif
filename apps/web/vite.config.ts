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
	plugins: [react(), brandHtml()],
});
