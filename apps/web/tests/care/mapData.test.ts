import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { careFeatures, KIND_COLORS, OUTLINE_COLOR, PAPER_COLOR } from "../../src/features/care/mapData.ts";
import { careStyle } from "../../src/features/care/mapStyle.ts";
import { KIND_CHOICES } from "../../src/features/care/text.ts";
import { contrast } from "../support/contrast.ts";
import { CARE_FILE } from "../support/care.ts";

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
		assert.equal(colours.length, 5);
		assert.equal(new Set(colours.map((colour) => colour.toLowerCase())).size, 5);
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
	const style = careStyle();

	it("draws a sheet of paper and the points, from data held by the page", () =>
	{
		assert.equal(style.version, 8);
		assert.deepEqual(style.layers.map((layer) => layer.id), ["paper", "care"]);
		assert.deepEqual(Object.keys(style.sources), ["care"]);
	});

	it("asks nothing from any server: no tiles, no fonts, no icons", () =>
	{
		const text = JSON.stringify(style);
		assert.doesNotMatch(text, /https?:|glyphs|sprite|tiles|url/i);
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
		const sites = ["match", ["get", "kind"], ["hospital", "health-centre"], true, false];
		assert.deepEqual(layer?.layout?.["circle-sort-key" as keyof typeof layer.layout], ["case", sites, 1, 0]);
		assert.deepEqual((layer?.paint as Record<string, unknown>)["circle-radius"], ["case", sites, 11, ["step", ["get", "count"], 4, 2, 6, 4, 8]]);
	});
});
