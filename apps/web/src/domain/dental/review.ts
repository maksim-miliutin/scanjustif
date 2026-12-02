import { isIsoDate } from "../documents/dates.ts";
import { parseAmountInput } from "../documents/money.ts";
import type {
	Alternatives,
	Base,
	DentalQuote,
	DocumentFieldName,
	LineFieldName,
	Limit,
	MadeIn,
	Panier,
	QuoteField,
	QuoteLine,
	Subcontracting,
} from "./types.ts";

/** What one control of the form holds. */
export type Entry = { text: string; absent: boolean };

export type LineEntry = Record<LineFieldName, Entry>;

export type QuoteEntry = {
	document: Record<DocumentFieldName, Entry>;
	lines: readonly LineEntry[];
};

export type EntryProblem = { line: number | null; name: LineFieldName | DocumentFieldName };

export type QuoteConfirmation = {
	quote: DentalQuote;
	/** Values that could not be read, the document first, then line by line. */
	invalid: EntryProblem[];
};

const BLANK: Entry = { text: "", absent: false };

export function emptyLine(): LineEntry
{
	return {
		treatment: BLANK,
		tooth: BLANK,
		code: BLANK,
		nature: BLANK,
		material: BLANK,
		panier: BLANK,
		limitCents: BLANK,
		feeCents: BLANK,
		deviceCents: BLANK,
		base: BLANK,
		amoCents: BLANK,
		restCents: BLANK,
	};
}

export function emptyEntry(): QuoteEntry
{
	return {
		document: {
			quoteDate: BLANK,
			validUntil: BLANK,
			madeIn: BLANK,
			subcontracting: BLANK,
			alternatives: BLANK,
			totalFeeCents: BLANK,
			totalBaseCents: BLANK,
			totalAmoCents: BLANK,
			totalRestCents: BLANK,
		},
		lines: [emptyLine()],
	};
}

type Parse<T> = (text: string) => T | null;

const asText: Parse<string> = (text) => text;

const asCode: Parse<string> = (text) => text.replace(/\s+/g, "").toUpperCase();

const asDate: Parse<string> = (text) => (isIsoDate(text) ? text : null);

const asBase: Parse<Base> = (text) => (/^nr$/i.test(text) ? "NR" : parseAmountInput(text));

const asLimit: Parse<Limit> = (text) => (/^aucun$/i.test(text) ? "none" : parseAmountInput(text));

const asPanier: Parse<Panier> = (text) => (/^[1-4]$/.test(text) ? (Number(text) as Panier) : null);

function oneOf<T extends string>(...values: readonly T[]): Parse<T>
{
	return (text) => values.find((value) => value === text) ?? null;
}

const asMadeIn = oneOf<MadeIn>("ue", "hors-ue");

const asSubcontracting = oneOf<Subcontracting>("none", "ue", "hors-ue", "unplaced");

const asAlternatives = oneOf<Alternatives>("yes", "no");

/**
 * Turns the form into confirmed fields. An empty control stays missing, and a line with
 * nothing in it is left out. Nothing is ever read as zero.
 */
export function confirmQuote(entry: QuoteEntry): QuoteConfirmation
{
	const invalid: EntryProblem[] = [];

	function confirm<T>(
		line: number | null,
		name: LineFieldName | DocumentFieldName,
		given: Entry,
		parse: Parse<T>,
	): QuoteField<T>
	{
		if (given.absent)
		{
			return { status: "absent" };
		}

		const text = given.text.trim();
		if (text === "")
		{
			return { status: "missing" };
		}

		const value = parse(text);
		if (value === null)
		{
			invalid.push({ line, name });

			return { status: "missing" };
		}

		return { status: "confirmed", value, source: { kind: "manual" } };
	}

	function top<T>(name: DocumentFieldName, parse: Parse<T>): QuoteField<T>
	{
		return confirm(null, name, entry.document[name], parse);
	}

	const document = {
		quoteDate: top("quoteDate", asDate),
		validUntil: top("validUntil", asDate),
		madeIn: top("madeIn", asMadeIn),
		subcontracting: top("subcontracting", asSubcontracting),
		alternatives: top("alternatives", asAlternatives),
		totalFeeCents: top("totalFeeCents", parseAmountInput),
		totalBaseCents: top("totalBaseCents", parseAmountInput),
		totalAmoCents: top("totalAmoCents", parseAmountInput),
		totalRestCents: top("totalRestCents", parseAmountInput),
	};

	const lines = entry.lines.flatMap((given, index): QuoteLine[] =>
	{
		if (Object.values(given).every((each) => !each.absent && each.text.trim() === ""))
		{
			return [];
		}

		const number = index + 1;
		const read = <T>(name: LineFieldName, parse: Parse<T>) => confirm(number, name, given[name], parse);

		return [{
			number,
			treatment: read("treatment", asText),
			tooth: read("tooth", asText),
			code: read("code", asCode),
			nature: read("nature", asText),
			material: read("material", asText),
			panier: read("panier", asPanier),
			limitCents: read("limitCents", asLimit),
			feeCents: read("feeCents", parseAmountInput),
			deviceCents: read("deviceCents", parseAmountInput),
			base: read("base", asBase),
			amoCents: read("amoCents", parseAmountInput),
			restCents: read("restCents", parseAmountInput),
		}];
	});

	return { quote: { ...document, lines }, invalid };
}
