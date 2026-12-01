import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
	confirmQuote,
	emptyEntry,
	emptyLine,
	type Entry,
	type LineEntry,
	type QuoteEntry,
} from "../../src/domain/dental/review.ts";
import type { LineFieldName } from "../../src/domain/dental/types.ts";

const typed = (text: string): Entry => ({ text, absent: false });
const manual = <T>(value: T) => ({ status: "confirmed", value, source: { kind: "manual" } });
const missing = { status: "missing" };

function line(values: Partial<Record<LineFieldName, string>>): LineEntry
{
	const entry = emptyLine();
	for (const [name, text] of Object.entries(values))
	{
		entry[name as LineFieldName] = typed(text);
	}

	return entry;
}

function quoteOf(...lines: LineEntry[]): QuoteEntry
{
	return { ...emptyEntry(), lines };
}

describe("quote form", () =>
{
	it("starts with one empty line", () =>
	{
		assert.equal(emptyEntry().lines.length, 1);
		assert.deepEqual(confirmQuote(emptyEntry()).quote.lines, []);
	});

	it("reads typed values into confirmed fields", () =>
	{
		const entry = quoteOf(line({
			tooth: " 26 ",
			panier: "2",
			limitCents: "566,50",
			feeCents: "1 500,00 €",
			deviceCents: "1 000",
			base: "120",
			amoCents: "72,00",
			restCents: "1 428,00",
		}));
		entry.document.quoteDate = typed("2026-11-20");
		entry.document.madeIn = typed("ue");
		entry.document.subcontracting = typed("unplaced");
		entry.document.alternatives = typed("no");
		entry.document.totalFeeCents = typed("1500");

		const { quote, invalid } = confirmQuote(entry);
		const [first] = quote.lines;

		assert.deepEqual(invalid, []);
		assert.deepEqual(first?.tooth, manual("26"));
		assert.deepEqual(first?.panier, manual(2));
		assert.deepEqual(first?.limitCents, manual(56650));
		assert.deepEqual(first?.feeCents, manual(150000));
		assert.deepEqual(first?.deviceCents, manual(100000));
		assert.deepEqual(first?.base, manual(12000));
		assert.deepEqual(first?.amoCents, manual(7200));
		assert.deepEqual(first?.restCents, manual(142800));
		assert.deepEqual(quote.quoteDate, manual("2026-11-20"));
		assert.deepEqual(quote.madeIn, manual("ue"));
		assert.deepEqual(quote.subcontracting, manual("unplaced"));
		assert.deepEqual(quote.alternatives, manual("no"));
		assert.deepEqual(quote.totalFeeCents, manual(150000));
	});

	it("keeps an empty value missing, never zero", () =>
	{
		const { quote } = confirmQuote(quoteOf(line({ tooth: "26", amoCents: "  " })));

		assert.deepEqual(quote.lines[0]?.amoCents, missing);
		assert.deepEqual(quote.totalAmoCents, missing);
		assert.deepEqual(quote.validUntil, missing);
	});

	it("lets the absent mark win over typed text", () =>
	{
		const entry = quoteOf(emptyLine());
		entry.lines[0]!.limitCents = { text: "100", absent: true };
		entry.document.validUntil = { text: "", absent: true };

		const { quote, invalid } = confirmQuote(entry);

		assert.deepEqual(quote.lines[0]?.limitCents, { status: "absent" });
		assert.deepEqual(quote.validUntil, { status: "absent" });
		assert.deepEqual(invalid, []);
	});

	it("reads NR in the base column", () =>
	{
		const { quote, invalid } = confirmQuote(quoteOf(line({ base: "nr" }), line({ base: "N.R." })));

		assert.deepEqual(quote.lines[0]?.base, manual("NR"));
		assert.deepEqual(quote.lines[1]?.base, missing);
		assert.deepEqual(invalid, [{ line: 2, name: "base" }]);
	});

	it("reads Aucun in the limit column, and nothing else as a word", () =>
	{
		const { quote, invalid } = confirmQuote(quoteOf(line({ limitCents: "Aucun" }), line({ limitCents: "Aucune limite" })));

		assert.deepEqual(quote.lines[0]?.limitCents, manual("none"));
		assert.deepEqual(quote.lines[1]?.limitCents, missing);
		assert.deepEqual(invalid, [{ line: 2, name: "limitCents" }]);
	});

	it("normalises an act code", () =>
	{
		const { quote } = confirmQuote(quoteOf(line({ code: " hbld 090 " })));

		assert.deepEqual(quote.lines[0]?.code, manual("HBLD090"));
	});

	it("skips an empty line and keeps the numbers", () =>
	{
		const { quote } = confirmQuote(quoteOf(line({ tooth: "26" }), emptyLine(), line({ tooth: "36" })));

		assert.deepEqual(quote.lines.map((each) => each.number), [1, 3]);
	});

	it("reports unreadable values with their line", () =>
	{
		const entry = quoteOf(line({ feeCents: "abc", panier: "5" }));
		entry.document.quoteDate = typed("2026-02-30");
		entry.document.madeIn = typed("ailleurs");

		const { quote, invalid } = confirmQuote(entry);

		assert.deepEqual(invalid, [
			{ line: null, name: "quoteDate" },
			{ line: null, name: "madeIn" },
			{ line: 1, name: "panier" },
			{ line: 1, name: "feeCents" },
		]);
		assert.deepEqual(quote.lines[0]?.feeCents, missing);
	});
});
