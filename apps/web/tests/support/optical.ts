import type { Entry } from "../../src/domain/documents/entry.ts";
import { confirmOpticalQuote, emptyOpticalEntry } from "../../src/domain/optical/review.ts";
import type { DocumentFieldName, LensFieldName, OpticalQuote, Side } from "../../src/domain/optical/types.ts";

export type OpticalValues = Partial<Record<DocumentFieldName, string>>;

export type LensValues = Partial<Record<LensFieldName, string>>;

type Extra = { right?: LensValues; left?: LensValues; absent?: readonly ("validUntil" | "offer")[] };

const typed = (text: string): Entry => ({ text, absent: false });

/** An optical quote built through the form, as the screen builds it. */
export function opticalFrom(document: OpticalValues, { right = {}, left = {}, absent = [] }: Extra = {}): OpticalQuote
{
	const form = emptyOpticalEntry();
	for (const [name, text] of Object.entries(document))
	{
		form.document[name as DocumentFieldName] = typed(text);
	}

	for (const name of absent)
	{
		form.document[name] = { text: form.document[name].text, absent: true };
	}

	const lenses: Record<Side, LensValues> = { right, left };
	for (const side of ["right", "left"] as const)
	{
		for (const [name, text] of Object.entries(lenses[side]))
		{
			form[side][name as LensFieldName] = typed(text);
		}
	}

	const { quote, invalid } = confirmOpticalQuote(form);
	if (invalid.length > 0)
	{
		throw new Error(`Unreadable test values: ${invalid.map((each) => `${each.side ?? ""} ${each.name}`).join(", ")}`);
	}

	return quote;
}

/** An invented quote of 20 November 2026, valid two months. */
export const DATES: OpticalValues = { issued: "2026-11-20", validUntil: "2027-01-20" };

export const TODAY = "2026-12-03";
