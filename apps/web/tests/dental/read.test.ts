import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { checkQuote } from "../../src/domain/dental/check.ts";
import { readQuote, type QuoteReading } from "../../src/domain/dental/read.ts";
import { confirmQuote, type QuoteEntry } from "../../src/domain/dental/review.ts";
import { linesFromText } from "../../src/domain/documents/lines.ts";
import {
	alternatives,
	FORM_ROWS,
	FORM_TOTALS,
	frontPage,
	GUIDE,
	identity,
	OFFICIAL,
	pageOf,
	QUOTE_ROWS,
	QUOTE_TOTALS,
	tableItems,
	type Cut,
	type Row,
} from "../support/quote-pages.ts";

/** The filled texts of the form, so that a test names only what was read. */
function filled(entry: QuoteEntry)
{
	const texts = (record: Record<string, { text: string; absent: boolean }>) =>
		Object.fromEntries(Object.entries(record).filter(([, value]) => value.text !== "").map(([name, value]) => [name, value.text]));

	return { document: texts(entry.document), lines: entry.lines.map(texts) };
}

function found(reading: QuoteReading)
{
	assert.ok(reading.found, "no table found");

	return { ...filled(reading.entry), lineCount: reading.lineCount, pages: reading.pages };
}

const table = (how: Cut = "cells") => pageOf(2, [...identity(2), ...tableItems(OFFICIAL, QUOTE_ROWS, QUOTE_TOTALS)], how);

describe("readQuote", () =>
{
	it("reads every cell of the official form and the total", () =>
	{
		assert.deepEqual(found(readQuote([table()])), {
			document: FORM_TOTALS,
			lines: FORM_ROWS,
			lineCount: 3,
			pages: [2],
		});
	});

	it("reads the same when a program cuts its text into words or letters", () =>
	{
		for (const how of ["words", "letters"] as const)
		{
			assert.deepEqual(found(readQuote([table(how)])).lines, FORM_ROWS, how);
		}
	});

	it("keeps an act name that runs over two lines, under the other cells or around them", () =>
	{
		const rows: Row[] = [{ ...QUOTE_ROWS[0], nature: ["Couronne dentoportée", "céramo-métallique"] }, { ...QUOTE_ROWS[1] }];
		for (const wrap of ["below", "around"] as const)
		{
			const page = pageOf(2, tableItems(OFFICIAL, rows, QUOTE_TOTALS, wrap));
			const { lines } = found(readQuote([page]));

			assert.deepEqual(lines.map((line) => [line.nature, line.code]), [
				["Couronne dentoportée céramo-métallique", "HBLD491"],
				["Inlay core", "HBLD745"],
			], wrap);
		}
	});

	it("reads the dates of the first page and nothing about the patient", () =>
	{
		const reading = readQuote([pageOf(1, frontPage("20/11/2026", "20/05/2027")), table()]);
		const { document, lines } = found(reading);

		assert.deepEqual([document["quoteDate"], document["validUntil"]], ["2026-11-20", "2027-05-20"]);
		const all = JSON.stringify({ document, lines });
		assert.ok(!/FICTIF|1970/.test(all), all);
	});

	it("stops before the alternatives", () =>
	{
		const page = pageOf(2, [...tableItems(OFFICIAL, QUOTE_ROWS, null), ...alternatives(OFFICIAL)]);

		assert.equal(found(readQuote([page])).lineCount, 3);
	});

	it("goes on over a second page and takes the total printed on the last", () =>
	{
		const first = pageOf(2, [...identity(2), ...tableItems(OFFICIAL, QUOTE_ROWS.slice(0, 2), null)]);
		const second = pageOf(3, [...identity(3), ...tableItems(OFFICIAL, QUOTE_ROWS.slice(2), QUOTE_TOTALS)]);
		const { lines, document, pages } = found(readQuote([first, second]));

		assert.deepEqual(lines, FORM_ROWS);
		assert.deepEqual(document, FORM_TOTALS);
		assert.deepEqual(pages, [2, 3]);
	});

	it("reads the worked example of the 2019 guide, which the checks then find consistent", () =>
	{
		// "Exemple 5" of Les Chirurgiens-Dentistes de France, page 109, as printed.
		const free = { treatment: "1", tooth: "31", panier: "3", limit: "Aucun" };
		const rows: Row[] = [
			{ ...free, code: "LBLD015", nature: "Pose d'un implant", material: "2", fee: "800,00 €", base: "NR", amo: "0,00 €", rest: "800,00 €" },
			{ ...free, code: "LAPB002", nature: "Dégagement et activation d'un implant", fee: "200,00 €", base: "NR", amo: "0,00 €", rest: "200,00 €" },
			{ ...free, code: "HBLD012", nature: "Infrastructure coronaire sur un implant", material: "2", fee: "300,00 €", base: "NR", amo: "0,00 €", rest: "300,00 €" },
			{ ...free, code: "HBLD418", nature: "Couronne sur un implant", material: "3", fee: "650,00 €", base: "107,50 €", amo: "75,25 €", rest: "574,75 €" },
		];
		const totals = { fee: "1 950,00 €", base: "107,50 €", amo: "75,25 €", rest: "1 874,75 €" };
		const reading = readQuote([pageOf(2, tableItems(GUIDE, rows, totals))]);
		assert.ok(reading.found);
		assert.equal(reading.lineCount, 4);
		assert.equal(reading.entry.document.totalRestCents.text, "1 874,75");

		const entry = { ...reading.entry, document: { ...reading.entry.document, quoteDate: { text: "2026-11-20", absent: false } } };
		const { quote, invalid } = confirmQuote(entry);
		const checks = checkQuote(quote, "2026-11-30");

		assert.deepEqual(invalid, []);
		assert.deepEqual(
			checks.filter((check) => ["D2", "D3a", "D3b", "D4", "D4-total"].includes(check.ruleId) && check.status !== "consistent"),
			[],
		);
	});

	it("keeps unusual cells as printed, empties a lone euro sign, and takes only a basket from 1 to 4", () =>
	{
		const page = pageOf(2, tableItems(OFFICIAL, [{ ...QUOTE_ROWS[2], panier: "B", amo: "€", base: "- €" }], null));
		const [line] = found(readQuote([page])).lines;

		assert.deepEqual([line?.["panier"], line?.["amoCents"], line?.["base"]], [undefined, undefined, "- €"]);
	});

	it("leaves out text far below the last act", () =>
	{
		const page = pageOf(2, [...tableItems(OFFICIAL, QUOTE_ROWS, null), { text: "Suite au verso", x: 300, y: 560 }]);
		const { lines } = found(readQuote([page]));

		assert.equal(lines.at(-1)?.["nature"], "Acte hors nomenclature");
	});

	it("reads one act followed by a note in the words of the headings", () =>
	{
		const note = { text: "(***) Montant remboursé par l'Assurance Maladie obligatoire", x: 300, y: 275 };
		const page = pageOf(2, [...tableItems(OFFICIAL, QUOTE_ROWS.slice(0, 1), QUOTE_TOTALS), note]);

		assert.deepEqual(found(readQuote([page])).lines.map((line) => line["code"]), ["HBLD491"]);
	});

	it("adds a euro sign printed alone under an amount to its act", () =>
	{
		const sign = { text: "€", x: OFFICIAL.right.fee - 4, y: OFFICIAL.firstRow + 8 };
		const page = pageOf(2, [...tableItems(OFFICIAL, QUOTE_ROWS, QUOTE_TOTALS), sign]);

		assert.equal(found(readQuote([page])).lineCount, 3);
	});

	it("takes the total of the last page that prints one", () =>
	{
		const first = pageOf(2, tableItems(OFFICIAL, QUOTE_ROWS.slice(0, 2), { fee: "770,00 €", base: "210,00 €", amo: "126,00 €", rest: "644,00 €" }));
		const second = pageOf(3, tableItems(OFFICIAL, QUOTE_ROWS.slice(2), QUOTE_TOTALS));

		assert.deepEqual(found(readQuote([first, second])).document, FORM_TOTALS);
	});

	it("finds no table in a receipt, in typed text, under the headings of an alternative or without a basket", () =>
	{
		const receipt = pageOf(1, [{ text: "TOTAL TTC", x: 40, y: 100 }, { text: "24,90 €", x: 200, y: 100 }]);
		const typed = { page: 1, lines: linesFromText(QUOTE_ROWS.map((row) => Object.values(row).join(" ")).join("\n")) };
		const rows = tableItems(OFFICIAL, QUOTE_ROWS, QUOTE_TOTALS);
		const alternative = pageOf(2, [...rows, { text: "Réalisé par", x: 826, y: 110 }]);
		const basketless = pageOf(2, rows.filter((item) => !/^(Panier|\(\*\*\*\*\))$/.test(item.text)));

		for (const page of [receipt, typed, alternative, basketless])
		{
			assert.deepEqual(readQuote([page]), { found: false });
		}
	});
});
