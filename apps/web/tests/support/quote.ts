import { confirmQuote, emptyEntry, emptyLine, type Entry } from "../../src/domain/dental/review.ts";
import type { DentalQuote, DocumentFieldName, LineFieldName } from "../../src/domain/dental/types.ts";

export type LineValues = Partial<Record<LineFieldName, string>>;

export type DocumentValues = Partial<Record<DocumentFieldName, string>>;

/** Marks a control as "absent from the quote". */
export const ABSENT = "(absent)";

const entry = (text: string): Entry => (text === ABSENT ? { text: "", absent: true } : { text, absent: false });

/** A quote built through the form, as the screen builds it. */
export function quoteFrom(document: DocumentValues, ...lines: LineValues[]): DentalQuote
{
	const form = emptyEntry();
	for (const [name, text] of Object.entries(document))
	{
		form.document[name as DocumentFieldName] = entry(text);
	}

	const filled = lines.map((values) =>
	{
		const line = emptyLine();
		for (const [name, text] of Object.entries(values))
		{
			line[name as LineFieldName] = entry(text);
		}

		return line;
	});

	const { quote, invalid } = confirmQuote({ ...form, lines: filled });
	if (invalid.length > 0)
	{
		throw new Error(`Unreadable test values: ${invalid.map((each) => each.name).join(", ")}`);
	}

	return quote;
}

/** An invented line that agrees with itself and with the official list of 2026. */
export const GOOD_LINE: LineValues = {
	code: "HBLD491",
	material: "céramométallique",
	panier: "2",
	limitCents: "566,50",
	feeCents: "550,00",
	deviceCents: "300,00",
	base: "120,00",
	amoCents: "72,00",
	restCents: "478,00",
};
