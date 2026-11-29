export type Amount = {
	cents: number;
	/** The digits were guessed from look-alike letters such as O or B. */
	doubtful: boolean;
};

const MAX_UNIT_DIGITS = 9;

// Thousands may be grouped by a space, a no-break space or a narrow no-break space.
const UNITS = String.raw`\d{1,3}(?:[ \u00a0\u202f]\d{3})+|\d{1,${MAX_UNIT_DIGITS}}`;

// The trailing check keeps dates, phone numbers, weights and percentages from reading as money.
const PRINTED = new RegExp(
	String.raw`(?<![\d.,])(-\s?)?(${UNITS})(?:\s?,\s?|\.)(\d{2})(?!\d|[.,]\d|\s?%)`,
	"g",
);

const TYPED = new RegExp(String.raw`^(${UNITS})(?:\s?[,.]\s?(\d{1,2}))?\s?(?:€|EUR)?$`, "i");

const LOOK_ALIKE_TOKEN = /(?<![\p{L}\d])[\dOoBIl]+(?:\s?,\s?|\.)[\dOoBIl]{2}(?=EUR|€|(?![\p{L}\d]))/gu;

const LOOK_ALIKE_DIGITS: Record<string, string> = { O: "0", o: "0", B: "8", I: "1", l: "1" };

const LONE_AMOUNT = /^-?\s?[\dOoBIl][\dOoBIl \u00a0\u202f]*(?:\s?,\s?|\.)[\dOoBIl]{2}\s?(?:€|EUR)?$/;

function toCents(units: string, decimals: string): number | null
{
	const digits = units.replace(/\D/g, "");
	if (digits.length > MAX_UNIT_DIGITS)
	{
		return null;
	}

	return Number(digits) * 100 + Number(decimals.padEnd(2, "0"));
}

// Every replacement is one character for one, so positions still match the printed text.
function repairLookAlikes(text: string): string
{
	return text.replace(LOOK_ALIKE_TOKEN, (token) =>
	{
		if (!/\d/.test(token))
		{
			return token;
		}

		return token.replace(/[OoBIl]/g, (letter) => LOOK_ALIKE_DIGITS[letter] ?? letter);
	});
}

export function findAmounts(text: string): Amount[]
{
	const repaired = repairLookAlikes(text);
	const amounts: Amount[] = [];

	for (const match of repaired.matchAll(PRINTED))
	{
		const [printed, minus, units = "", decimals = ""] = match;
		const value = toCents(units, decimals);
		if (value === null)
		{
			continue;
		}

		amounts.push({
			cents: minus !== undefined && value !== 0 ? -value : value,
			doubtful: text.slice(match.index, match.index + printed.length) !== printed,
		});
	}

	return amounts;
}

export function isLoneAmount(text: string): boolean
{
	return LONE_AMOUNT.test(text.trim()) && findAmounts(text).length === 1;
}

/** Strict reading of a form field. Returns null instead of guessing. */
export function parseAmountInput(text: string): number | null
{
	const match = TYPED.exec(text.trim());
	if (match === null)
	{
		return null;
	}

	const [, units = "", decimals = ""] = match;

	return toCents(units, decimals);
}

/** Without a currency the result is plain digits that parseAmountInput reads back. */
export function formatCents(cents: number, currency: string | null = null): string
{
	const sign = cents < 0 ? "-" : "";
	const absolute = Math.abs(cents);
	const units = String(Math.trunc(absolute / 100)).replace(/\B(?=(\d{3})+$)/g, "\u202f");
	const decimals = String(absolute % 100).padStart(2, "0");
	const suffix = currency === null ? "" : `\u00a0${currency === "EUR" ? "€" : currency}`;

	return `${sign}${units},${decimals}${suffix}`;
}
