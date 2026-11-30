import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { linesFromText } from "../../src/domain/documents/lines.ts";
import { readCurrency, readMerchant, readPurchaseDate } from "../../src/domain/receipts/header.ts";

function page(...rows: string[])
{
	return { page: 1, lines: linesFromText(rows.join("\n")) };
}

function onLines(...lineIds: string[])
{
	return { kind: "document", page: 1, lineIds };
}

describe("merchant", () =>
{
	it("takes the shop name above the address", () =>
	{
		const merchant = readMerchant(page(
			"ÉPICERIE DES TILLEULS",
			"12 rue de l’Exemple",
			"00000 Villefictive",
			"SIRET 000 000 000 00000",
			"PAIN 3,20 €",
		));

		assert.deepEqual(merchant, { status: "suggested", value: "ÉPICERIE DES TILLEULS", source: onLines("line-1") });
	});

	it("never offers thanks, a payment network, a register number or an identifier", () =>
	{
		const merchant = readMerchant(page(
			"MERCI DE VOTRE VISITE",
			"CARTE BANCAIRE VISA",
			"CAISSE 04",
			"SIRET 000 000 000 00000",
			"Tel 01 23 45 67 89",
			"www.exemple.test",
		));

		assert.deepEqual(merchant, { status: "missing" });
	});

	it("passes over the headings printed above the articles", () =>
	{
		for (const heading of ["LIBELLÉ    TTC", "ARTICLE    PRIX TTC", "DÉSIGNATION    QTÉ    MONTANT", "VENTE AU COMPTOIR"])
		{
			const merchant = readMerchant(page("MARCHÉ DU PORT", heading, "PAIN 3,20"));

			assert.equal(merchant.status, "suggested", heading);
		}
	});

	it("keeps a shop name that starts like a heading", () =>
	{
		assert.equal(readMerchant(page("ARTICLES DE MARINE", "PAIN 3,20")).status, "suggested");
	});

	it("keeps a station name that contains TOTAL", () =>
	{
		assert.equal(readMerchant(page("TOTAL ACCESS", "GAZOLE 40,00")).status, "suggested");
	});

	it("lets the user choose between two visible names", () =>
	{
		const merchant = readMerchant(page("MARCHÉ DU PORT", "SARL LES DEUX QUAIS", "PAIN 3,20"));

		assert.equal(merchant.status, "needs-review");
	});

	it("does not look below the first price", () =>
	{
		assert.deepEqual(readMerchant(page("PAIN 3,20", "CHOCOLAT")), { status: "missing" });
	});
});

describe("purchase date", () =>
{
	it("takes the day printed next to the time", () =>
	{
		const date = readPurchaseDate(page("Carte valable depuis le 01/01/2026", "28/11/2026 12:04", "Soldes le 15/01/2027"));

		assert.deepEqual(date, { status: "suggested", value: "2026-11-28", source: onLines("line-2") });
	});

	it("ignores expiry, return and reprint days", () =>
	{
		const date = readPurchaseDate(page(
			"Offre valable jusqu’au 31/12/2026",
			"Retour avant le 15/12/2026",
			"DUPLICATA du 29/11/2026 09:00",
			"28-11-2026",
		));

		assert.deepEqual(date, { status: "suggested", value: "2026-11-28", source: onLines("line-4") });
	});

	it("asks when two days compete or the year is short", () =>
	{
		assert.equal(readPurchaseDate(page("27/11/2026", "28/11/2026")).status, "needs-review");
		assert.equal(readPurchaseDate(page("DATE 28/11/26")).status, "needs-review");
	});

	it("is found even when the merchant cannot be read", () =>
	{
		const receipt = page("***", "28/11/2026");

		assert.equal(readMerchant(receipt).status, "missing");
		assert.equal(readPurchaseDate(receipt).status, "suggested");
	});
});

describe("currency", () =>
{
	it("suggests the euro when only the euro is printed", () =>
	{
		assert.deepEqual(readCurrency(page("TOTAL TTC 24,90EUR")), {
			status: "suggested",
			value: "EUR",
			source: onLines("line-1"),
		});
	});

	it("stays unknown when nothing is printed", () =>
	{
		assert.deepEqual(readCurrency(page("BOUTIQUE EUROPE", "TOTAL 24,90")), { status: "missing" });
	});

	it("asks about another or a conflicting currency", () =>
	{
		assert.equal(readCurrency(page("TOTAL CHF 24,90")).status, "needs-review");
		assert.equal(readCurrency(page("TOTAL 24,90 €", "SOIT 23,00 CHF")).status, "needs-review");
	});
});
