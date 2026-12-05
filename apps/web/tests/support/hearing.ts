import type { Entry } from "../../src/domain/documents/entry.ts";
import { confirmHearingQuote, emptyHearingEntry } from "../../src/domain/hearing/review.ts";
import type { AidFieldName, DocumentFieldName, Ear, HearingQuote } from "../../src/domain/hearing/types.ts";

export type HearingValues = Partial<Record<DocumentFieldName, string>>;

export type AidValues = Partial<Record<AidFieldName, string>>;

type Extra = { right?: AidValues; left?: AidValues; absent?: readonly ("validUntil" | "prescribed" | "offer")[] };

const typed = (text: string): Entry => ({ text, absent: false });

/** A hearing aid quote built through the form, as the screen builds it. */
export function hearingFrom(document: HearingValues, { right = {}, left = {}, absent = [] }: Extra = {}): HearingQuote
{
	const form = emptyHearingEntry();
	for (const [name, text] of Object.entries(document))
	{
		form.document[name as DocumentFieldName] = typed(text);
	}

	for (const name of absent)
	{
		form.document[name] = { text: form.document[name].text, absent: true };
	}

	const aids: Record<Ear, AidValues> = { right, left };
	for (const ear of ["right", "left"] as const)
	{
		for (const [name, text] of Object.entries(aids[ear]))
		{
			form[ear][name as AidFieldName] = typed(text);
		}
	}

	const { quote, invalid } = confirmHearingQuote(form);
	if (invalid.length > 0)
	{
		throw new Error(`Unreadable test values: ${invalid.map((each) => `${each.ear ?? ""} ${each.name}`).join(", ")}`);
	}

	return quote;
}

/** An invented quote of 20 November 2026, valid two months, after a prescription of 6 November. */
export const DATES: HearingValues = { issued: "2026-11-20", validUntil: "2027-01-20", prescribed: "2026-11-06" };

export const TODAY = "2026-12-05";
