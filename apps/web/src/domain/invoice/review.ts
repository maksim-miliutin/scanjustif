import { isIsoDate } from "../documents/dates.ts";
import type { Entry } from "../documents/entry.ts";
import { parseAmountInput } from "../documents/money.ts";
import type { DocumentFieldName, Invoice, InvoiceLine, LineFieldName } from "./types.ts";

export type InvoiceLineEntry = Record<LineFieldName, Entry>;

export type InvoiceEntry = {
	document: Record<DocumentFieldName, Entry>;
	lines: readonly InvoiceLineEntry[];
};

export type InvoiceProblem = { line: number | null; name: LineFieldName | DocumentFieldName };

export type InvoiceConfirmation = {
	invoice: Invoice;
	/** Values that could not be read, the document first, then line by line. */
	invalid: InvoiceProblem[];
};

const BLANK: Entry = { text: "", absent: false };

export function emptyInvoiceLine(): InvoiceLineEntry
{
	return { label: BLANK, amountCents: BLANK };
}

export function emptyInvoiceEntry(): InvoiceEntry
{
	return {
		document: { admission: BLANK, discharge: BLANK, psychiatry: BLANK, totalCents: BLANK },
		lines: [emptyInvoiceLine()],
	};
}

type Parse<T> = (text: string) => T | null;

const asDate: Parse<string> = (text) => (isIsoDate(text) ? text : null);

const asWard: Parse<boolean> = (text) => (text === "yes" ? true : text === "no" ? false : null);

/**
 * Turns the form into values. An empty control gives null, a line with nothing in it is
 * left out, and nothing is ever read as zero.
 */
export function confirmInvoice(entry: InvoiceEntry): InvoiceConfirmation
{
	const invalid: InvoiceProblem[] = [];

	function read<T>(line: number | null, name: LineFieldName | DocumentFieldName, given: Entry, parse: Parse<T>): T | null
	{
		const text = given.text.trim();
		if (text === "")
		{
			return null;
		}

		const value = parse(text);
		if (value === null)
		{
			invalid.push({ line, name });
		}

		return value;
	}

	const top = <T>(name: DocumentFieldName, parse: Parse<T>) => read(null, name, entry.document[name], parse);

	const admission = top("admission", asDate);
	let discharge = top("discharge", asDate);
	const psychiatry = top("psychiatry", asWard);
	const totalCents = top("totalCents", parseAmountInput);

	// Dates written as YYYY-MM-DD sort as text in the order of the calendar.
	if (admission !== null && discharge !== null && discharge < admission)
	{
		invalid.push({ line: null, name: "discharge" });
		discharge = null;
	}

	const lines = entry.lines.flatMap((given, index): InvoiceLine[] =>
	{
		if (given.label.text.trim() === "" && given.amountCents.text.trim() === "")
		{
			return [];
		}

		const number = index + 1;

		return [{
			number,
			label: read(number, "label", given.label, (text) => text),
			amountCents: read(number, "amountCents", given.amountCents, parseAmountInput),
		}];
	});

	// The document comes first among the problems, as on the form.
	invalid.sort((first, second) => (first.line ?? 0) - (second.line ?? 0));

	return { invoice: { admission, discharge, psychiatry, totalCents, lines }, invalid };
}
