import { isIsoDate } from "../documents/dates.ts";
import type { Entry } from "../documents/entry.ts";
import { parseAmountInput } from "../documents/money.ts";
import type { AgeGroup, Aid, AidFieldName, DocumentFieldName, Ear, Fitting, HearingQuote } from "./types.ts";

export type AidEntry = Record<AidFieldName, Entry>;

export type HearingEntry = {
	document: Record<DocumentFieldName, Entry>;
	right: AidEntry;
	left: AidEntry;
};

export type HearingProblem = { ear: Ear | null; name: AidFieldName | DocumentFieldName };

export type HearingConfirmation = {
	quote: HearingQuote;
	/** Values that could not be read, the quote first, then the right ear, then the left. */
	invalid: HearingProblem[];
};

const BLANK: Entry = { text: "", absent: false };

function emptyAid(): AidEntry
{
	return { fitting: BLANK, previous: BLANK, priceCents: BLANK };
}

export function emptyHearingEntry(): HearingEntry
{
	return {
		document: {
			issued: BLANK,
			validUntil: BLANK,
			prescribed: BLANK,
			group: BLANK,
			offer: BLANK,
			suppliesCents: BLANK,
			totalCents: BLANK,
			amoCents: BLANK,
			amcCents: BLANK,
			remainingCents: BLANK,
		},
		right: emptyAid(),
		left: emptyAid(),
	};
}

type Parse<T> = (text: string) => T | null;

const asDate: Parse<string> = (text) => (isIsoDate(text) ? text : null);

const GROUPS: readonly AgeGroup[] = ["adult", "young"];

const asGroup: Parse<AgeGroup> = (text) => GROUPS.find((group) => group === text) ?? null;

const FITTINGS: readonly Fitting[] = ["first", "renewal"];

const asFitting: Parse<Fitting> = (text) => FITTINGS.find((fitting) => fitting === text) ?? null;

/** Turns the form into values. An empty control gives null, and nothing is ever read as zero. */
export function confirmHearingQuote(entry: HearingEntry): HearingConfirmation
{
	const invalid: HearingProblem[] = [];

	function read<T>(ear: Ear | null, name: AidFieldName | DocumentFieldName, given: Entry, parse: Parse<T>): T | null
	{
		const text = given.absent ? "" : given.text.trim();
		if (text === "")
		{
			return null;
		}

		const value = parse(text);
		if (value === null)
		{
			invalid.push({ ear, name });
		}

		return value;
	}

	const top = <T>(name: DocumentFieldName, parse: Parse<T>) => read(null, name, entry.document[name], parse);
	// An offer marked empty is not read: what was typed in it stays on the form only.
	const empty = entry.document.offer.absent;
	const inOffer = <T>(name: DocumentFieldName, parse: Parse<T>) => (empty ? null : top(name, parse));

	const issued = top("issued", asDate);
	let validUntil = top("validUntil", asDate);
	// Dates written as YYYY-MM-DD sort as text in the order of the calendar.
	if (issued !== null && validUntil !== null && validUntil < issued)
	{
		invalid.push({ ear: null, name: "validUntil" });
		validUntil = null;
	}

	const prescribed = top("prescribed", asDate);
	const group = top("group", asGroup);
	const suppliesCents = inOffer("suppliesCents", parseAmountInput);
	const totalCents = inOffer("totalCents", parseAmountInput);
	const amoCents = inOffer("amoCents", parseAmountInput);
	const amcCents = inOffer("amcCents", parseAmountInput);
	const remainingCents = inOffer("remainingCents", parseAmountInput);

	function aid(ear: Ear): Aid
	{
		if (empty)
		{
			return { fitting: null, previous: null, priceCents: null };
		}

		const fitting = read(ear, "fitting", entry[ear].fitting, asFitting);
		// The date of a previous aid only means something for a renewal; one after the quote is a slip.
		let previous = fitting === "renewal" ? read(ear, "previous", entry[ear].previous, asDate) : null;
		if (issued !== null && previous !== null && previous > issued)
		{
			invalid.push({ ear, name: "previous" });
			previous = null;
		}

		return { fitting, previous, priceCents: read(ear, "priceCents", entry[ear].priceCents, parseAmountInput) };
	}

	const right = aid("right");
	const left = aid("left");

	// The quote comes first among the problems, as on the form.
	const order = (problem: HearingProblem) => (problem.ear === null ? 0 : problem.ear === "right" ? 1 : 2);
	invalid.sort((first, second) => order(first) - order(second));

	return {
		quote: {
			issued,
			validUntil,
			validityAbsent: entry.document.validUntil.absent,
			prescribed,
			prescriptionAbsent: entry.document.prescribed.absent,
			group,
			offerAbsent: empty,
			right,
			left,
			suppliesCents,
			totalCents,
			amoCents,
			amcCents,
			remainingCents,
		},
		invalid,
	};
}
