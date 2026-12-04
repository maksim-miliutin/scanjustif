import { isIsoDate } from "../documents/dates.ts";
import type { Entry } from "../documents/entry.ts";
import { parseAmountInput } from "../documents/money.ts";
import type { DocumentFieldName, Lens, LensDesign, LensFieldName, OpticalQuote, Side } from "./types.ts";

export type LensEntry = Record<LensFieldName, Entry>;

export type OpticalEntry = {
	document: Record<DocumentFieldName, Entry>;
	right: LensEntry;
	left: LensEntry;
};

export type OpticalProblem = { side: Side | null; name: LensFieldName | DocumentFieldName };

export type OpticalConfirmation = {
	quote: OpticalQuote;
	/** Values that could not be read, the quote first, then the right lens, then the left. */
	invalid: OpticalProblem[];
};

const BLANK: Entry = { text: "", absent: false };

function emptyLens(): LensEntry
{
	return { design: BLANK, sphere: BLANK, cylinder: BLANK, priceCents: BLANK };
}

export function emptyOpticalEntry(): OpticalEntry
{
	return {
		document: {
			issued: BLANK,
			validUntil: BLANK,
			offer: BLANK,
			frameCents: BLANK,
			adaptationCents: BLANK,
			pairingCents: BLANK,
			supplementsCents: BLANK,
			subtotalCents: BLANK,
			amoCents: BLANK,
			amcCents: BLANK,
			remainingCents: BLANK,
		},
		right: emptyLens(),
		left: emptyLens(),
	};
}

const POWER = /^([+\-−]?)\s*(\d{1,2})(?:[.,](\d{1,2}))?$/;

/**
 * A sphere or a cylinder of a prescription, in hundredths of a dioptre. "Plan" is zero.
 * Powers come in quarters of a dioptre; anything else is not read.
 */
export function parsePowerInput(text: string): number | null
{
	const trimmed = text.trim();
	if (/^plan$/i.test(trimmed))
	{
		return 0;
	}

	const match = POWER.exec(trimmed);
	if (match === null)
	{
		return null;
	}

	const [, sign = "", units = "", decimals = ""] = match;
	const size = Number(units) * 100 + Number(decimals.padEnd(2, "0"));
	if (size % 25 !== 0 || size > 3000)
	{
		return null;
	}

	return sign === "" || sign === "+" ? size : -size;
}

/** Written as on a prescription, sign first: "+0,25", "-2,00", "0,00". */
function formatPower(hundredths: number): string
{
	const size = Math.abs(hundredths);
	const text = `${Math.floor(size / 100)},${String(size % 100).padStart(2, "0")}`;

	return hundredths > 0 ? `+${text}` : hundredths < 0 ? `-${text}` : text;
}

/**
 * The power a quarter of a dioptre up or down. An empty or unreadable value starts from
 * zero; the power stays within ±30.
 */
export function stepPower(text: string, direction: -1 | 1): string
{
	const now = parsePowerInput(text) ?? 0;

	return formatPower(Math.min(3000, Math.max(-3000, now + 25 * direction)));
}

const DESIGNS: readonly LensDesign[] = ["unifocal", "multifocal", "progressive"];

type Parse<T> = (text: string) => T | null;

const asDate: Parse<string> = (text) => (isIsoDate(text) ? text : null);

const asDesign: Parse<LensDesign> = (text) => DESIGNS.find((design) => design === text) ?? null;

/** Turns the form into values. An empty control gives null, and nothing is ever read as zero. */
export function confirmOpticalQuote(entry: OpticalEntry): OpticalConfirmation
{
	const invalid: OpticalProblem[] = [];

	function read<T>(side: Side | null, name: LensFieldName | DocumentFieldName, given: Entry, parse: Parse<T>): T | null
	{
		const text = given.absent ? "" : given.text.trim();
		if (text === "")
		{
			return null;
		}

		const value = parse(text);
		if (value === null)
		{
			invalid.push({ side, name });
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
		invalid.push({ side: null, name: "validUntil" });
		validUntil = null;
	}

	const frameCents = inOffer("frameCents", parseAmountInput);
	const adaptationCents = inOffer("adaptationCents", parseAmountInput);
	const pairingCents = inOffer("pairingCents", parseAmountInput);
	const supplementsCents = inOffer("supplementsCents", parseAmountInput);
	const subtotalCents = inOffer("subtotalCents", parseAmountInput);
	const amoCents = inOffer("amoCents", parseAmountInput);
	const amcCents = inOffer("amcCents", parseAmountInput);
	const remainingCents = inOffer("remainingCents", parseAmountInput);

	const lens = (side: Side): Lens =>
		empty
			? { design: null, sphere: null, cylinder: null, priceCents: null }
			: {
				design: read(side, "design", entry[side].design, asDesign),
				sphere: read(side, "sphere", entry[side].sphere, parsePowerInput),
				cylinder: read(side, "cylinder", entry[side].cylinder, parsePowerInput),
				priceCents: read(side, "priceCents", entry[side].priceCents, parseAmountInput),
			};
	const right = lens("right");
	const left = lens("left");

	// The quote comes first among the problems, as on the form.
	const order = (problem: OpticalProblem) => (problem.side === null ? 0 : problem.side === "right" ? 1 : 2);
	invalid.sort((first, second) => order(first) - order(second));

	return {
		quote: {
			issued,
			validUntil,
			validityAbsent: entry.document.validUntil.absent,
			offerAbsent: entry.document.offer.absent,
			frameCents,
			right,
			left,
			adaptationCents,
			pairingCents,
			supplementsCents,
			subtotalCents,
			amoCents,
			amcCents,
			remainingCents,
		},
		invalid,
	};
}
