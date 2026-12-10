import assert from "node:assert/strict";
import { readFileSync, statSync } from "node:fs";
import { describe, it } from "node:test";

import { careFeatures, KIND_COLORS, OUTLINE_COLOR, PAPER_COLOR } from "../../src/features/care/mapData.ts";
import { BASEMAP_FLAVOR } from "../../src/features/care/mapFlavor.ts";
import { ATTRIBUTION, careStyle } from "../../src/features/care/mapStyle.ts";
import { KIND_CHOICES } from "../../src/features/care/text.ts";
import { CARE_FILE } from "../support/care.ts";
import { contrast } from "../support/contrast.ts";

describe("the points on the map", () =>
{
	it("are one feature for each point, in the order of the file, longitude first", () =>
	{
		const { type, features } = careFeatures(CARE_FILE.points);
		assert.equal(type, "FeatureCollection");
		assert.equal(features.length, CARE_FILE.points.length);
		assert.deepEqual(features[1], {
			type: "Feature",
			geometry: { type: "Point", coordinates: [2.3381, 48.8612] },
			properties: { kind: "dentist", title: "3 chirurgiens-dentistes", address: "5 Rue Fictive 75001 Paris", category: "", count: 3 },
		});
		assert.deepEqual(
			features.map((feature) => feature.geometry.coordinates),
			CARE_FILE.points.map((point) => [point.lon, point.lat]),
		);
	});

	it("name a site, and never a practitioner", () =>
	{
		const [hospital] = careFeatures(CARE_FILE.points).features;
		assert.deepEqual(hospital?.properties, {
			kind: "hospital",
			title: "HOPITAL FICTIF",
			address: "1 Rue Fictive 75001 Paris",
			category: "Centre hospitalier",
			count: 1,
		});
		for (const { properties } of careFeatures(CARE_FILE.points).features)
		{
			assert.deepEqual(Object.keys(properties).sort(), ["address", "category", "count", "kind", "title"]);
		}
	});

	it("are empty for no points", () =>
	{
		assert.deepEqual(careFeatures([]), { type: "FeatureCollection", features: [] });
	});
});

describe("the colours of the map", () =>
{
	it("give every kind its own", () =>
	{
		const colours = KIND_CHOICES.map((choice) => KIND_COLORS[choice.kind]);
		assert.equal(colours.length, 6);
		assert.equal(new Set(colours.map((colour) => colour.toLowerCase())).size, 6);
		// Hospitals and clinics are both large circles: their colours are far apart, not two shades of one.
		assert.equal(KIND_COLORS.hospital, "#D55E00");
		assert.equal(KIND_COLORS.clinic, "#56B4E9");
		for (const colour of colours)
		{
			assert.match(colour, /^#[0-9a-f]{6}$/i);
		}
	});

	it("draw a dot that stands out from the paper by its outline", () =>
	{
		assert.ok(contrast(OUTLINE_COLOR, PAPER_COLOR) >= 3, `${contrast(OUTLINE_COLOR, PAPER_COLOR).toFixed(2)}`);
	});
});

describe("the style of the map", () =>
{
	const files = { tiles: "https://site.test/care/region.pmtiles", glyphs: "https://site.test/care/fonts/{fontstack}/{range}.pbf" };
	const style = careStyle(files);
	const basemap = style.layers.filter((layer) => layer.id !== "care");

	it("draws the basemap and then the points, from data held by the page", () =>
	{
		assert.equal(style.version, 8);
		assert.equal(style.layers[0]?.id, "background");
		assert.equal(style.layers.at(-1)?.id, "care");
		assert.ok(basemap.length > 40, `${basemap.length} layers of basemap`);
		assert.deepEqual(Object.keys(style.sources), ["basemap", "care"]);
		for (const layer of basemap.filter((each) => "source" in each))
		{
			assert.equal((layer as { source: string }).source, "basemap", layer.id);
		}
	});

	it("reads its tiles from one archive and its glyphs from one folder, both of this site", () =>
	{
		assert.deepEqual(style.sources["basemap"], { type: "vector", url: `pmtiles://${files.tiles}`, attribution: ATTRIBUTION });
		assert.equal(style.glyphs, files.glyphs);
		assert.equal(style.sprite, undefined);
		// Every address in the style is one it was given, or a link of the credit.
		const credit: string[] = ATTRIBUTION.match(/https?:\/\/[^"]+/g) ?? [];
		const addresses = (JSON.stringify(style).match(/https?:\/\/[^"\\]+/g) ?? []).filter((address) => !credit.includes(address));
		assert.deepEqual([...new Set(addresses)].sort(), [files.glyphs, files.tiles].sort());
	});

	it("names the credit that the licence of OpenStreetMap asks for", () =>
	{
		assert.match(ATTRIBUTION, /^© <a href="https:\/\/www\.openstreetmap\.org\/copyright">OpenStreetMap<\/a> contributors/);
		assert.match(ATTRIBUTION, /Protomaps/);
	});

	it("draws no icon: the sprite is not served, and the points are the only symbols", () =>
	{
		for (const layer of basemap)
		{
			const icon = (layer as { layout?: Record<string, unknown> }).layout?.["icon-image"];
			if (layer.id === "places_locality")
			{
				// A dot beside a town, below the zoom of 8, which the map never shows.
				assert.deepEqual(icon, ["step", ["zoom"], ["case", ["==", ["get", "capital"], "yes"], "capital", "townspot"], 8, ""]);
			}
			else
			{
				assert.equal(icon, undefined, layer.id);
			}
		}
	});

	it("writes names in French, in the three fonts that the site serves", () =>
	{
		const text = JSON.stringify(basemap);
		assert.ok(text.includes("name:fr"));
		// The fonts of a layer are strings among the words of its expressions: the ones with Noto in the name.
		const words = (value: unknown): string[] => (typeof value === "string" ? [value] : Array.isArray(value) ? value.flatMap(words) : []);
		const fonts = new Set(basemap.flatMap((layer) => words((layer as { layout?: Record<string, unknown> }).layout?.["text-font"])).filter((word) => /noto/i.test(word)));
		// The Devanagari font is named by the style for a script that Paris does not hold; the others are the files of the site.
		fonts.delete("Noto Sans Devanagari Regular v1");
		assert.deepEqual([...fonts].sort(), ["noto-sans-italic", "noto-sans-medium", "noto-sans-regular"]);
	});

	it("serves, for each font, the ranges of glyphs of French: letters, the ligature, the apostrophe", () =>
	{
		for (const font of ["noto-sans-regular", "noto-sans-medium", "noto-sans-italic"])
		{
			for (const range of ["0-255", "256-511", "8192-8447"])
			{
				assert.ok(statSync(new URL(`../../public/care/fonts/${font}/${range}.pbf`, import.meta.url)).size > 10_000, `${font} ${range}`);
			}
		}

		assert.match(readFileSync(new URL("../../public/care/fonts/OFL-noto-sans.txt", import.meta.url), "utf8"), /SIL Open Font License/);
	});

	it("keeps the basemap pale, with labels that stay readable and none of the colours of the points", () =>
	{
		for (const name of ["roads_label_minor", "roads_label_major", "ocean_label", "subplace_label", "city_label", "state_label", "country_label", "address_label"] as const)
		{
			assert.ok(contrast(BASEMAP_FLAVOR[name], PAPER_COLOR) >= 4.5, `${name} on the paper`);
			assert.ok(contrast(BASEMAP_FLAVOR[name], "#ffffff") >= 4.5, `${name} on white`);
		}

		const colours = Object.values(BASEMAP_FLAVOR).filter((value): value is string => typeof value === "string" && value.startsWith("#")).map((value) => value.toLowerCase());
		for (const colour of Object.values(KIND_COLORS))
		{
			assert.ok(!colours.includes(colour.toLowerCase()), colour);
		}

		assert.equal(BASEMAP_FLAVOR.background, PAPER_COLOR);
		assert.equal(BASEMAP_FLAVOR.earth, PAPER_COLOR);
	});

	it("colours each kind, and draws the sites over the practitioners", () =>
	{
		const text = JSON.stringify(style);
		for (const colour of Object.values(KIND_COLORS))
		{
			assert.ok(text.includes(colour), colour);
		}

		assert.ok(text.includes(OUTLINE_COLOR) && text.includes(PAPER_COLOR));
	});

	it("sorts the sites last, so that they are drawn over the practitioners", () =>
	{
		const layer = style.layers.find((each) => each.id === "care");
		const sites = ["match", ["get", "kind"], ["hospital", "clinic", "health-centre"], true, false];
		assert.deepEqual(layer?.layout?.["circle-sort-key" as keyof typeof layer.layout], ["case", sites, 1, 0]);
		assert.deepEqual((layer?.paint as Record<string, unknown>)["circle-radius"], ["case", sites, 11, ["step", ["get", "count"], 4, 2, 6, 4, 8]]);
	});
});
