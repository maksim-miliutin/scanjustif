import { monthsAfter } from "../documents/dates.ts";
import type { CheckStatus } from "../documents/types.ts";
import type { AidFieldName, DocumentFieldName, HearingQuote, OfferItem } from "./types.ts";

export type HearingRuleId = "A1" | "A2" | "A3";

export type HearingFinding =
	| { kind: "expired"; validUntil: string }
	| { kind: "short-validity"; minimum: string }
	| { kind: "no-validity" }
	| { kind: "no-prescription" }
	| { kind: "prescription-after"; prescribed: string }
	| { kind: "no-offer" };

export type HearingCheck = {
	ruleId: HearingRuleId;
	status: Exclude<CheckStatus, "read-only">;
	/** The line of the offer, or null for the quote as a whole. */
	item: OfferItem | null;
	findings: readonly HearingFinding[];
	/** Values that were needed and were not typed. For an ear, they are those of its side. */
	missing: readonly (DocumentFieldName | AidFieldName)[];
	/** Why nothing could be compared although no named value is missing. */
	reason?: "no-line";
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

/** The quote: its validity, its prescription and whether the 100 % santé offer is filled. */
export function checkHearingQuote(quote: HearingQuote, today: string): HearingCheck[]
{
	return [validity(quote, today), prescription(quote), offer(quote)];
}
