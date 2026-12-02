import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { siteAddresses } from "../../src/config/site.ts";

describe("siteAddresses", () =>
{
	it("gives the address of the site and of its preview on its own domain", () =>
	{
		assert.deepEqual(siteAddresses("/", "https://scanjustif.org"), {
			page: "https://scanjustif.org/",
			preview: "https://scanjustif.org/og-image.jpg",
		});
	});

	it("refuses an address without https, which would send a shared link to an insecure page", () =>
	{
		assert.throws(() => siteAddresses("/", "http://scanjustif.org"), /SITE_ORIGIN.*https/);
	});

	it("keeps the folder a host serves the site from", () =>
	{
		assert.deepEqual(siteAddresses("/scanjustif/", "https://maksim-miliutin.github.io"), {
			page: "https://maksim-miliutin.github.io/scanjustif/",
			preview: "https://maksim-miliutin.github.io/scanjustif/og-image.jpg",
		});
	});
});
