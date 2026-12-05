import { plainForm } from "./text.ts";

/** A civil date as YYYY-MM-DD. It never goes through Date, so no time zone can move it. */
export type FoundDate = {
	iso: string;
	/** The year was printed with two digits. */
	doubtful: boolean;
};

const MONTHS: Record<string, number> = {
	JANVIER: 1, JANV: 1, JAN: 1,
	FEVRIER: 2, FEVR: 2, FEV: 2,
	MARS: 3,
	AVRIL: 4, AVR: 4,
	MAI: 5,
	JUIN: 6,
	JUILLET: 7, JUIL: 7,
	AOUT: 8, AOU: 8,
	SEPTEMBRE: 9, SEPT: 9, SEP: 9,
	OCTOBRE: 10, OCT: 10,
	NOVEMBRE: 11, NOV: 11,
	DECEMBRE: 12, DEC: 12,
};

// One separator is used twice, and nothing numeric continues on either side.
const NUMERIC = /(?<![\d/.-])(\d{1,2})([/.-])(\d{1,2})\2(\d{4}|\d{2})(?!\d|[/.-]\d)/g;

const WORDED = /(?<!\d)(1ER|\d{1,2})\s+([A-Z]+)\.?\s+(\d{4}|\d{2})(?!\d)/g;

function daysInMonth(year: number, month: number): number
{
	if (month === 2)
	{
		const leap = (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;

		return leap ? 29 : 28;
	}

	return [4, 6, 9, 11].includes(month) ? 30 : 31;
}

function toIso(year: number, month: number, day: number): string | null
{
	if (year < 1900 || year > 2099 || month < 1 || month > 12)
	{
		return null;
	}

	if (day < 1 || day > daysInMonth(year, month))
	{
		return null;
	}

	return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

function read(day: number, month: number, yearText: string): FoundDate | null
{
	const short = yearText.length === 2;
	const iso = toIso(Number(yearText) + (short ? 2000 : 0), month, day);

	return iso === null ? null : { iso, doubtful: short };
}

export function findDates(text: string): FoundDate[]
{
	const dates: FoundDate[] = [];

	for (const [, day = "", , month = "", year = ""] of text.matchAll(NUMERIC))
	{
		const date = read(Number(day), Number(month), year);
		if (date !== null)
		{
			dates.push(date);
		}
	}

	for (const [, day = "", name = "", year = ""] of plainForm(text).matchAll(WORDED))
	{
		const date = read(Number.parseInt(day, 10), MONTHS[name] ?? 0, year);
		if (date !== null)
		{
			dates.push(date);
		}
	}

	return dates;
}

export function isIsoDate(text: string): boolean
{
	const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text);
	if (match === null)
	{
		return false;
	}

	return toIso(Number(match[1]), Number(match[2]), Number(match[3])) !== null;
}

/** The calendar day shown where the device is, which is what "today" means to a person. */
export function localDay(moment: Date): string
{
	const month = String(moment.getMonth() + 1).padStart(2, "0");
	const day = String(moment.getDate()).padStart(2, "0");

	return `${moment.getFullYear()}-${month}-${day}`;
}

/** The same day some months later, or the last day of that month when it is shorter. */
export function monthsAfter(iso: string, months: number): string
{
	const [year = 0, month = 0, day = 0] = iso.split("-").map(Number);
	const target = new Date(Date.UTC(year, month - 1 + months, 1));
	const last = new Date(Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0)).getUTCDate();
	target.setUTCDate(Math.min(day, last));

	return target.toISOString().slice(0, 10);
}

export function formatIsoDate(iso: string): string
{
	return iso.split("-").reverse().join("/");
}
