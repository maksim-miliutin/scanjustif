/**
 * Amounts that the patient pays during a stay, in cents, from the day each takes effect,
 * until a later one replaces it. Update them and the date when a new text is published.
 *
 * Daily fee (forfait journalier): order of 27 February 2026, in force on 1 March 2026,
 * 23 € and 17 € in psychiatry; 20 € and 15 € from 1 January 2018.
 * https://www.fhf.fr/sites/default/files/2026-03/joe_20260228_0051_0037_1.pdf
 *
 * Flat participation on costly acts: decree 2026-228 of 30 March 2026, "plafonnée à 32
 * euros" from 1 April 2026; 24 € from 1 January 2019, decree 2018-1257.
 * https://www.fhf.fr/sites/default/files/2026-04/joe_20260331_0077_0035.pdf
 */
export const INVOICE_RATES_CHECKED_ON = "2026-12-02";

type Daily = readonly [from: string, generalCents: number, psychiatryCents: number];

const DAILY: readonly Daily[] = [
	["2018-01-01", 2000, 1500],
	["2026-03-01", 2300, 1700],
];

const FLAT_CAP: readonly (readonly [from: string, cents: number])[] = [
	["2019-01-01", 2400],
	["2026-04-01", 3200],
];

/** The last row in force on the day. Dates written as YYYY-MM-DD sort as text. */
function inForce<Row extends readonly [string, ...number[]]>(rows: readonly Row[], day: string): Row | null
{
	return rows.findLast(([from]) => from <= day) ?? null;
}

export function dailyFee(day: string, psychiatry: boolean): number | null
{
	const row = inForce(DAILY, day);
	if (row === null)
	{
		return null;
	}

	return psychiatry ? row[2] : row[1];
}

export function flatParticipationCap(day: string): number | null
{
	return inForce(FLAT_CAP, day)?.[1] ?? null;
}
