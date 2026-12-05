import { monthsAfter } from "../documents/dates.ts";
import type { CheckStatus } from "../documents/types.ts";
import { ADULT_LIMIT_CENTS, aidLimit, HEARING_LIMITS_FROM, RENEWAL_MONTHS, YOUNG_LIMIT_CENTS } from "./limits.ts";
import type { AidFieldName, DocumentFieldName, Ear, HearingQuote, OfferItem } from "./types.ts";

export type HearingRuleId = "A1" | "A2" | "A3" | "A4" | "A5" | "A6" | "A7";

export type HearingFinding =
	| { kind: "expired"; validUntil: string }
	| { kind: "short-validity"; minimum: string }
	| { kind: "no-validity" }
	| { kind: "no-prescription" }
	| { kind: "prescription-after"; prescribed: string }
	| { kind: "no-offer" }
	| { kind: "above-limit"; priceCents: number; limitCents: number }
	| { kind: "above-highest-limit"; priceCents: number; limitCents: number }
	| { kind: "early-renewal"; previous: string; allowedFrom: string }
	| { kind: "total-differs"; expectedCents: number; foundCents: number }
	| { kind: "remaining-differs"; expectedCents: number; foundCents: number };

export type HearingCheck = {
	ruleId: HearingRuleId;
	status: Exclude<CheckStatus, "read-only">;
	/** The line of the offer, or null for the quote as a whole. */
	item: OfferItem | null;
	findings: readonly HearingFinding[];
	/** Values that were needed and were not typed. For an ear, they are those of its side. */
	missing: readonly (DocumentFieldName | AidFieldName)[];
	/** Why nothing could be compared although no named value is missing. */
	reason?: "no-line" | "before-table";
};

/** A finding wins over a gap, and a gap wins over agreement. */
function result(
	ruleId: HearingRuleId,
	item: OfferItem | null,
	findings: readonly HearingFinding[],
	missing: HearingCheck["missing"] = [],
	reason?: HearingCheck["reason"],
): HearingCheck
{
	const open = missing.length > 0 || reason !== undefined;
	const status = findings.length > 0 ? "needs-review" : open ? "incomplete" : "consistent";

	return { ruleId, status, item, findings, missing, ...(reason === undefined ? {} : { reason }) };
}

/** The blank of the quote asks for a validity of at least two months. */
function validity(quote: HearingQuote, today: string): HearingCheck
{
	if (quote.validityAbsent)
	{
		return result("A1", null, [{ kind: "no-validity" }]);
	}

	const { issued, validUntil } = quote;
	if (validUntil === null)
	{
		return result("A1", null, [], ["validUntil"]);
	}

	const findings: HearingFinding[] = validUntil < today ? [{ kind: "expired", validUntil }] : [];
	if (issued === null)
	{
		return result("A1", null, findings, ["issued"]);
	}

	const minimum = monthsAfter(issued, 2);
	if (validUntil < minimum)
	{
		findings.push({ kind: "short-validity", minimum });
	}

	return result("A1", null, findings);
}

/** A hearing aid is fitted only on a medical prescription, which the blank asks to date. */
function prescription(quote: HearingQuote): HearingCheck
{
	if (quote.prescriptionAbsent)
	{
		return result("A2", null, [{ kind: "no-prescription" }]);
	}

	const { issued, prescribed } = quote;
	if (prescribed === null || issued === null)
	{
		return result("A2", null, [], [...(prescribed === null ? (["prescribed"] as const) : []), ...(issued === null ? (["issued"] as const) : [])]);
	}

	return result("A2", null, prescribed > issued ? [{ kind: "prescription-after", prescribed }] : []);
}

/** Prices typed in the offer, in the order of the form. */
function pricedItems(quote: HearingQuote): [OfferItem, number][]
{
	const prices: [OfferItem, number | null][] = [
		["right", quote.right.priceCents],
		["left", quote.left.priceCents],
		["supplies", quote.suppliesCents],
	];

	return prices.filter((each): each is [OfferItem, number] => each[1] !== null);
}

/** The audioprosthetist must always offer a 100 % santé aid, and the quote shows it first. */
function offer(quote: HearingQuote): HearingCheck
{
	if (quote.offerAbsent)
	{
		return result("A3", null, [{ kind: "no-offer" }]);
	}

	return pricedItems(quote).length > 0 ? result("A3", null, []) : result("A3", null, [], [], "no-line");
}

/**
 * With the age, the limit itself. Without it, a price above the higher limit is asked about
 * and one under the lower agrees; between them nothing is known.
 */
function limit(quote: HearingQuote, ear: Ear, priceCents: number): HearingCheck
{
	if (quote.issued === null)
	{
		return result("A4", ear, [], ["issued"]);
	}

	if (quote.issued < HEARING_LIMITS_FROM)
	{
		return result("A4", ear, [], [], "before-table");
	}

	if (quote.group !== null)
	{
		const limitCents = aidLimit(quote.group);

		return result("A4", ear, priceCents > limitCents ? [{ kind: "above-limit", priceCents, limitCents }] : []);
	}

	if (priceCents > YOUNG_LIMIT_CENTS)
	{
		return result("A4", ear, [{ kind: "above-highest-limit", priceCents, limitCents: YOUNG_LIMIT_CENTS }]);
	}

	return priceCents <= ADULT_LIMIT_CENTS ? result("A4", ear, []) : result("A4", ear, [], ["group"]);
}

/** A renewal is paid for four years after the previous aid of the same ear. */
function renewal(quote: HearingQuote, ear: Ear): HearingCheck
{
	const { fitting, previous } = quote[ear];
	if (fitting === null)
	{
		return result("A5", ear, [], ["fitting"]);
	}

	if (fitting === "first")
	{
		return result("A5", ear, []);
	}

	if (previous === null)
	{
		return result("A5", ear, [], ["previous"]);
	}

	if (quote.issued === null)
	{
		return result("A5", ear, [], ["issued"]);
	}

	// The new aid is billed on the day of the quote at the earliest, so an earlier quote is asked about.
	const allowedFrom = monthsAfter(previous, RENEWAL_MONTHS);

	return result("A5", ear, quote.issued < allowedFrom ? [{ kind: "early-renewal", previous, allowedFrom }] : []);
}

/** An ear is checked once it has a price or a kind of fitting: only one ear may need an aid. */
function ears(quote: HearingQuote): HearingCheck[]
{
	return (["right", "left"] as const).flatMap((ear): HearingCheck[] =>
	{
		const { fitting, priceCents } = quote[ear];
		if (fitting === null && priceCents === null)
		{
			return [];
		}

		return [...(priceCents === null ? [] : [limit(quote, ear, priceCents)]), renewal(quote, ear)];
	});
}

function total(quote: HearingQuote): HearingCheck
{
	const prices = pricedItems(quote);
	if (prices.length === 0)
	{
		return result("A6", null, [], [], "no-line");
	}

	if (quote.totalCents === null)
	{
		return result("A6", null, [], ["totalCents"]);
	}

	const expectedCents = prices.reduce((sum, [, cents]) => sum + cents, 0);
	const foundCents = quote.totalCents;

	return result("A6", null, expectedCents === foundCents ? [] : [{ kind: "total-differs", expectedCents, foundCents }]);
}

function remaining(quote: HearingQuote): HearingCheck
{
	const { totalCents, amoCents, amcCents, remainingCents } = quote;
	if (totalCents === null || amoCents === null || amcCents === null || remainingCents === null)
	{
		return result("A7", null, [], [
			...(totalCents === null ? (["totalCents"] as const) : []),
			...(amoCents === null ? (["amoCents"] as const) : []),
			...(amcCents === null ? (["amcCents"] as const) : []),
			...(remainingCents === null ? (["remainingCents"] as const) : []),
		]);
	}

	const expectedCents = totalCents - amoCents - amcCents;

	return result("A7", null, expectedCents === remainingCents ? [] : [{ kind: "remaining-differs", expectedCents, foundCents: remainingCents }]);
}

/**
 * The quote first, then each ear of the 100 % santé offer, then its totals. An offer marked
 * empty is asked about and nothing in it is compared. Batteries and accessories count in the
 * total but are not compared: their sale price is limited only for some patients.
 */
export function checkHearingQuote(quote: HearingQuote, today: string): HearingCheck[]
{
	const head = [validity(quote, today), prescription(quote), offer(quote)];
	if (quote.offerAbsent)
	{
		return head;
	}

	return [...head, ...ears(quote), total(quote), remaining(quote)];
}
