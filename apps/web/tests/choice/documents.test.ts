import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { addressOf, choiceOf, GROUPS, headOf, kindOfOldHash, kindOfPath } from "../../src/features/choice/documents.ts";

const all = GROUPS.flatMap((group) => group.documents);

describe("the list of documents", () =>
{
	it("offers each document once, health first", () =>
	{
		assert.deepEqual(GROUPS.map((group) => group.name), ["Santé", "Achats"]);
		assert.deepEqual(all.map((each) => each.kind), ["dental", "optical", "hearing", "invoice", "care", "receipt"]);
	});

	it("gives each document its own address, the list being the root of the site", () =>
	{
		assert.deepEqual(all.map((each) => addressOf(each.kind, "/")), [
			"/devis-dentaire/",
			"/devis-optique/",
			"/devis-auditif/",
			"/facture-de-soins/",
			"/carte-des-soins/",
			"/ticket-de-caisse/",
		]);
		assert.equal(addressOf(null, "/"), "/");
		// A host may serve the site from a folder, as GitHub Pages does for a project.
		assert.equal(addressOf("care", "/scanjustif/"), "/scanjustif/carte-des-soins/");
		assert.equal(addressOf(null, "/scanjustif/"), "/scanjustif/");
	});

	it("opens a document from its address, with or without its last slash, and the list from any other", () =>
	{
		for (const each of all)
		{
			assert.equal(kindOfPath(addressOf(each.kind, "/"), "/"), each.kind);
			assert.equal(kindOfPath(addressOf(each.kind, "/").slice(0, -1), "/"), each.kind);
			assert.equal(kindOfPath(`${addressOf(each.kind, "/")}index.html`, "/"), each.kind);
			assert.equal(kindOfPath(addressOf(each.kind, "/scanjustif/"), "/scanjustif/"), each.kind);
		}
		for (const other of ["/", "", "/index.html", "/lunettes/", "/DEVIS-DENTAIRE/", "/devis-dentaire/x/", "/scanjustif/devis-dentaire/"])
		{
			assert.equal(kindOfPath(other, "/"), null, other);
		}
		assert.equal(kindOfPath("/devis-dentaire/", "/scanjustif/"), null);
		// Another folder of the same length is not the site.
		assert.equal(kindOfPath("/scanjustix/devis-dentaire/", "/scanjustif/"), null);
	});

	it("still opens the document of an older link, from when the addresses ended in #", () =>
	{
		assert.equal(kindOfOldHash("#devis-dentaire"), "dental");
		assert.equal(kindOfOldHash("#devis-optique"), "optical");
		assert.equal(kindOfOldHash("#devis-auditif"), "hearing");
		assert.equal(kindOfOldHash("#facture-de-soins"), "invoice");
		assert.equal(kindOfOldHash("#carte-des-soins"), "care");
		assert.equal(kindOfOldHash("#ticket-de-caisse"), "receipt");
		for (const other of ["", "#", "#lunettes", "#DEVIS-DENTAIRE"])
		{
			assert.equal(kindOfOldHash(other), null, other);
		}
	});

	it("gives each page a title and a description of its own, short enough to be shown whole", () =>
	{
		const heads = [headOf(null), ...all.map((each) => headOf(each.kind))];
		assert.equal(new Set(heads.map((head) => head.title)).size, heads.length);
		assert.equal(new Set(heads.map((head) => head.description)).size, heads.length);
		for (const head of heads)
		{
			assert.ok(head.title.includes("ScanJustif"), head.title);
			assert.ok(head.title.length <= 65, head.title);
			assert.ok(head.description.length >= 70 && head.description.length <= 160, head.description);
			// They are written into the page as they are: nothing that HTML would read as markup.
			assert.doesNotMatch(head.title + head.description, /[<>&"]/);
		}
		assert.match(headOf("dental").title, /devis dentaire/i);
		assert.match(headOf(null).description, /devis dentaire/);
	});

	it("finds a document by its kind", () =>
	{
		assert.equal(choiceOf("invoice").title, "Facture de soins");
		assert.ok(all.every((each) => choiceOf(each.kind) === each));
	});
});
