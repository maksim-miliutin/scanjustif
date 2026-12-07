import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { choiceOf, GROUPS, kindOfHash } from "../../src/features/choice/documents.ts";

const all = GROUPS.flatMap((group) => group.documents);

describe("the list of documents", () =>
{
	it("offers each document once, health first", () =>
	{
		assert.deepEqual(GROUPS.map((group) => group.name), ["Santé", "Achats"]);
		assert.deepEqual(all.map((each) => each.kind), ["dental", "optical", "hearing", "invoice", "care", "receipt"]);
	});

	it("gives each document its own address in the page", () =>
	{
		assert.deepEqual(all.map((each) => each.hash), [
			"#devis-dentaire",
			"#devis-optique",
			"#devis-auditif",
			"#facture-de-soins",
			"#carte-des-soins",
			"#ticket-de-caisse",
		]);
		assert.ok(all.every((each) => /^#[a-z-]+$/.test(each.hash)));
	});

	it("opens a document from its address, and the list from any other", () =>
	{
		assert.equal(kindOfHash("#devis-dentaire"), "dental");
		assert.equal(kindOfHash("#devis-optique"), "optical");
		assert.equal(kindOfHash("#devis-auditif"), "hearing");
		assert.equal(kindOfHash("#facture-de-soins"), "invoice");
		assert.equal(kindOfHash("#carte-des-soins"), "care");
		assert.equal(kindOfHash("#ticket-de-caisse"), "receipt");
		assert.equal(kindOfHash(""), null);
		assert.equal(kindOfHash("#"), null);
		assert.equal(kindOfHash("#lunettes"), null);
		assert.equal(kindOfHash("#DEVIS-DENTAIRE"), null);
	});

	it("finds a document by its kind", () =>
	{
		assert.equal(choiceOf("invoice").title, "Facture de soins");
		assert.ok(all.every((each) => choiceOf(each.kind) === each));
	});
});
