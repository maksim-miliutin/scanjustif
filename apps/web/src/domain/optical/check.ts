import type { CheckStatus } from "../documents/types.ts";
import {
	ADAPTATION_LIMIT_CENTS,
	FRAME_LIMIT_CENTS,
	lensLimit,
	lensLimitRange,
	OPTICAL_LIMITS_FROM,
	PAIRING_LIMIT_CENTS,
} from "./limits.ts";
import type { DocumentFieldName, LensDesign, LensFieldName, OfferItem, OpticalQuote, Side } from "./types.ts";

export type OpticalRuleId = "O1" | "O2" | "O3" | "O4" | "O5";

export type OpticalFinding =
	| { kind: "expired"; validUntil: string }
	| { kind: "short-validity"; minimum: string }
	| { kind: "no-validity" }
	| { kind: "no-offer" }
	| { kind: "above-limit"; priceCents: number; limitCents: number }
	| { kind: "above-design-limit"; design: LensDesign; priceCents: number; limitCents: number }
	| { kind: "subtotal-differs"; expectedCents: number; foundCents: number }
	| { kind: "remaining-differs"; expectedCents: number; foundCents: number };

export type OpticalCheck = {
	ruleId: OpticalRuleId;
	status: Exclude<CheckStatus, "read-only">;
	/** The line of the offer, or null for the quote as a whole. */
	item: OfferItem | null;
	findings: readonly OpticalFinding[];
	/** Values that were needed and were not typed. For a lens, they are those of its side. */
	missing: readonly (DocumentFieldName | LensFieldName)[];
	/** Why nothing could be compared although no named value is missing. */
	reason?: "no-line" | "before-table";
};

/** A finding wins over a gap, and a gap wins over agreement. */
function result(
	ruleId: OpticalRuleId,
	item: OfferItem | null,
	findings: readonly OpticalFinding[],
	missing: OpticalCheck["missing"] = [],
	reason?: OpticalCheck["reason"],
): OpticalCheck
{
	const open = missing.length > 0 || reason !== undefined;
	const status = findings.length > 0 ? "needs-review" : open ? "incomplete" : "consistent";

	return { ruleId, status, item, findings, missing, ...(reason === undefined ? {} : { reason }) };
}

/** The same day two months later, or the last day of that month when it is shorter. */
export function twoMonthsAfter(iso: string): string
{
	const [year = 0, month = 0, day = 0] = iso.split("-").map(Number);
	const target = new Date(Date.UTC(year, month + 1, 1));
	const last = new Date(Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0)).getUTCDate();
	target.setUTCDate(Math.min(day, last));

	return target.toISOString().slice(0, 10);
}

/** The blank of the quote asks for a validity of at least two months. */
function validity(quote: OpticalQuote, today: string): OpticalCheck
{
	if (quote.validityAbsent)
	{
		return result("O1", null, [{ kind: "no-validity" }]);
	}

	const { issued, validUntil } = quote;
	if (validUntil === null)
	{
		return result("O1", null, [], ["validUntil"]);
	}

	const findings: OpticalFinding[] = validUntil < today ? [{ kind: "expired", validUntil }] : [];
	if (issued === null)
	{
		return result("O1", null, findings, ["issued"]);
	}

	const minimum = twoMonthsAfter(issued);
	if (validUntil < minimum)
	{
		findings.push({ kind: "short-validity", minimum });
	}

	return result("O1", null, findings);
}

/** Prices typed in the offer, in the order of the form. */
function pricedItems(quote: OpticalQuote): [OfferItem, number][]
{
	const prices: [OfferItem, number | null][] = [
		["frame", quote.frameCents],
		["right", quote.right.priceCents],
		["left", quote.left.priceCents],
		["adaptation", quote.adaptationCents],
		["pairing", quote.pairingCents],
		["supplements", quote.supplementsCents],
	];

	return prices.filter((each): each is [OfferItem, number] => each[1] !== null);
}

/** An optician must always offer the 100 % santé equipment, and the quote shows it first. */
function offer(quote: OpticalQuote): OpticalCheck
{
	if (quote.offerAbsent)
	{
		return result("O2", null, [{ kind: "no-offer" }]);
	}

	return pricedItems(quote).length > 0 ? result("O2", null, []) : result("O2", null, [], [], "no-line");
}

/** Whether the limits are known for the date of the quote; a check when they are not. */
function dateGap(quote: OpticalQuote, item: OfferItem): OpticalCheck | null
{
	if (quote.issued === null)
	{
		return result("O3", item, [], ["issued"]);
	}

	return quote.issued < OPTICAL_LIMITS_FROM ? result("O3", item, [], [], "before-table") : null;
}

function fixedLimit(quote: OpticalQuote, item: OfferItem, priceCents: number, limitCents: number): OpticalCheck
{
	return dateGap(quote, item) ?? result("O3", item, priceCents > limitCents ? [{ kind: "above-limit", priceCents, limitCents }] : []);
}

/**
 * With the correction, the limit of the lens itself. Without it, a price above the highest
 * limit of the design is asked about and one under the lowest agrees; between them nothing is known.
 */
function lensCheck(quote: OpticalQuote, side: Side, priceCents: number): OpticalCheck
{
	const gap = dateGap(quote, side);
	if (gap !== null)
	{
		return gap;
	}

	const { design, sphere, cylinder } = quote[side];
	if (design === null)
	{
		return result("O3", side, [], ["design"]);
	}

	if (sphere !== null && cylinder !== null)
	{
		const limitCents = lensLimit(design, sphere, cylinder);

		return result("O3", side, priceCents > limitCents ? [{ kind: "above-limit", priceCents, limitCents }] : []);
	}

	const { lowestCents, highestCents } = lensLimitRange(design);
	if (priceCents > highestCents)
	{
		return result("O3", side, [{ kind: "above-design-limit", design, priceCents, limitCents: highestCents }]);
	}

	if (priceCents <= lowestCents)
	{
		return result("O3", side, []);
	}

	return result("O3", side, [], [...(sphere === null ? (["sphere"] as const) : []), ...(cylinder === null ? (["cylinder"] as const) : [])]);
}

/** Supplements are left out: their limits depend on what they are, which the quote does not always say. */
function limits(quote: OpticalQuote): OpticalCheck[]
{
	return pricedItems(quote).flatMap(([item, priceCents]): OpticalCheck[] =>
	{
		switch (item)
		{
			case "frame":
				return [fixedLimit(quote, item, priceCents, FRAME_LIMIT_CENTS)];
			case "adaptation":
				return [fixedLimit(quote, item, priceCents, ADAPTATION_LIMIT_CENTS)];
			case "pairing":
				return [fixedLimit(quote, item, priceCents, PAIRING_LIMIT_CENTS)];
			case "right":
			case "left":
				return [lensCheck(quote, item, priceCents)];
			case "supplements":
				return [];
		}
	});
}

function subtotal(quote: OpticalQuote): OpticalCheck
{
	const prices = pricedItems(quote);
	if (prices.length === 0)
	{
		return result("O4", null, [], [], "no-line");
	}

	if (quote.subtotalCents === null)
	{
		return result("O4", null, [], ["subtotalCents"]);
	}

	const expectedCents = prices.reduce((sum, [, cents]) => sum + cents, 0);
	const foundCents = quote.subtotalCents;

	return result("O4", null, expectedCents === foundCents ? [] : [{ kind: "subtotal-differs", expectedCents, foundCents }]);
}

function remaining(quote: OpticalQuote): OpticalCheck
{
	const { subtotalCents, amoCents, amcCents, remainingCents } = quote;
	if (subtotalCents === null || amoCents === null || amcCents === null || remainingCents === null)
	{
		return result("O5", null, [], [
			...(subtotalCents === null ? (["subtotalCents"] as const) : []),
			...(amoCents === null ? (["amoCents"] as const) : []),
			...(amcCents === null ? (["amcCents"] as const) : []),
			...(remainingCents === null ? (["remainingCents"] as const) : []),
		]);
	}

	const expectedCents = subtotalCents - amoCents - amcCents;

	return result("O5", null, expectedCents === remainingCents ? [] : [{ kind: "remaining-differs", expectedCents, foundCents: remainingCents }]);
}

/**
 * The quote first, then each priced line of the 100 % santé offer, then its totals. An
 * offer marked empty is asked about and nothing in it is compared.
 */
export function checkOpticalQuote(quote: OpticalQuote, today: string): OpticalCheck[]
{
	const head = [validity(quote, today), offer(quote)];
	if (quote.offerAbsent)
	{
		return head;
	}

	return [...head, ...limits(quote), subtotal(quote), remaining(quote)];
}
