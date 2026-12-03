import type { CheckStatus } from "../documents/types.ts";
import { officialBase } from "./bases.ts";
import { c2sLimit, standardLimit, type StandardPanier } from "./limits.ts";
import type { DentalQuote, DocumentFieldName, LineFieldName, Panier, QuoteField, QuoteLine } from "./types.ts";

export type RuleId =
	| "D1"
	| "D2"
	| "D3a"
	| "D3b"
	| "D4"
	| "D4-total"
	| "D5"
	| "D6"
	| "D7"
	| "D8-share"
	| "D8-limit"
	| "D9";

/** Each total of the quote and the column of the lines that it adds up. */
const TOTALS = [
	{ total: "totalFeeCents", part: "feeCents" },
	{ total: "totalBaseCents", part: "base" },
	{ total: "totalAmoCents", part: "amoCents" },
	{ total: "totalRestCents", part: "restCents" },
] as const;

export type TotalName = (typeof TOTALS)[number]["total"];

export type Finding =
	| { kind: "absent"; fields: readonly LineFieldName[] }
	| { kind: "above-printed-limit"; feeCents: number; limitCents: number }
	| { kind: "no-printed-limit"; panier: Panier }
	| { kind: "basket-differs"; printed: Panier; official: StandardPanier }
	| { kind: "limit-differs"; printedCents: number; officialCents: number }
	| { kind: "above-official-limit"; feeCents: number; officialCents: number }
	| { kind: "paid-above-base"; amoCents: number; baseCents: number }
	| { kind: "paid-without-base"; amoCents: number }
	| { kind: "device-above-fee"; deviceCents: number; feeCents: number }
	| { kind: "rest-differs"; expectedCents: number; foundCents: number }
	| { kind: "no-material" }
	| { kind: "expired"; validUntil: string }
	| { kind: "no-validity" }
	| { kind: "total-differs"; name: TotalName; expectedCents: number; foundCents: number }
	| { kind: "no-alternative" }
	| { kind: "no-manufacture-place" }
	| { kind: "no-subcontracting-answer" }
	| { kind: "subcontracting-without-place" }
	| { kind: "share-changes" }
	| { kind: "limit-falls"; feeCents: number; limitCents: number; nextCents: number }
	| { kind: "base-differs"; printedCents: number; officialCents: number; year: number }
	| { kind: "base-outside-nomenclature"; printedCents: number };

export type QuoteCheck = {
	ruleId: RuleId;
	status: Exclude<CheckStatus, "read-only">;
	/** Number of the line, or null for the document as a whole. */
	line: number | null;
	/** What to ask the dentist about. */
	findings: readonly Finding[];
	/** Values that were needed and are not confirmed. */
	missing: readonly (LineFieldName | DocumentFieldName)[];
	/** Why nothing could be compared although no named value is missing. */
	reason?: "code-not-listed" | "before-table" | "no-line" | "base-not-listed" | "conditional" | "not-reimbursed";
	/**
	 * Why an agreement had nothing to compare: basket 3 acts outside the list have no limit,
	 * and acts outside the nomenclature have no base.
	 */
	note?: "unlimited" | "outside-nomenclature";
};

/** Only a confirmed value takes part in a check. */
function valueOf<T>(field: QuoteField<T>): T | undefined
{
	return field.status === "confirmed" ? field.value : undefined;
}

function unconfirmed(line: QuoteLine, names: readonly LineFieldName[]): LineFieldName[]
{
	return names.filter((name) => line[name].status !== "confirmed");
}

/** An act that is not reimbursed pays nothing back, whether the quote prints 0 or leaves it out. */
function paidBack(line: QuoteLine): number | undefined
{
	return valueOf(line.amoCents) ?? (valueOf(line.base) === "NR" ? 0 : undefined);
}

/** The values the amounts of a line need. An act that is not reimbursed needs no amount paid back. */
function amountsNeeded(line: QuoteLine): LineFieldName[]
{
	return ["feeCents", "base", ...(valueOf(line.base) === "NR" ? [] : (["amoCents"] as const)), "restCents"];
}

/** A finding wins over a gap, and a gap wins over agreement. */
function result(
	ruleId: RuleId,
	line: number | null,
	findings: readonly Finding[],
	missing: QuoteCheck["missing"] = [],
	reason?: QuoteCheck["reason"],
): QuoteCheck
{
	const open = missing.length > 0 || reason !== undefined;
	const status = findings.length > 0 ? "needs-review" : open ? "incomplete" : "consistent";

	return { ruleId, status, line, findings, missing, ...(reason === undefined ? {} : { reason }) };
}

function completeness(line: QuoteLine): QuoteCheck
{
	const panier = valueOf(line.panier);
	const limited = panier !== undefined && panier !== 3;
	const needed: LineFieldName[] = ["panier", ...(limited ? (["limitCents"] as const) : []), ...amountsNeeded(line)];
	const absent = needed.filter((name) => line[name].status === "absent");
	const missing = unconfirmed(line, needed).filter((name) => !absent.includes(name));

	return result("D2", line.number, absent.length > 0 ? [{ kind: "absent", fields: absent }] : [], missing);
}

function printedLimit(line: QuoteLine): QuoteCheck[]
{
	const panier = valueOf(line.panier);
	if (panier === 3)
	{
		return [];
	}

	if (panier === undefined)
	{
		return [result("D3a", line.number, [], ["panier"])];
	}

	const limitCents = valueOf(line.limitCents);
	if (limitCents === "none")
	{
		return [result("D3a", line.number, [{ kind: "no-printed-limit", panier }])];
	}

	const feeCents = valueOf(line.feeCents);
	const above = limitCents !== undefined && feeCents !== undefined && feeCents > limitCents;

	return [result(
		"D3a",
		line.number,
		above ? [{ kind: "above-printed-limit", feeCents, limitCents }] : [],
		unconfirmed(line, ["limitCents", "feeCents"]),
	)];
}

function officialLimit(line: QuoteLine, quoteDate: QuoteField<string>): QuoteCheck
{
	const code = valueOf(line.code);
	const date = valueOf(quoteDate);
	const panier = valueOf(line.panier);
	if (code === undefined || date === undefined || panier === undefined)
	{
		return result("D3b", line.number, [], [
			...(code === undefined ? (["code"] as const) : []),
			...(date === undefined ? (["quoteDate"] as const) : []),
			...(panier === undefined ? (["panier"] as const) : []),
		]);
	}

	const year = Number(date.slice(0, 4));
	if (year < 2026)
	{
		return result("D3b", line.number, [], [], "before-table");
	}

	const standard = panier === 4 ? null : standardLimit(code, year);
	const officialCents = panier === 4 ? c2sLimit(code, year) : (standard?.cents ?? null);
	if (officialCents === null)
	{
		// The list holds the acts of baskets 1, 2 and 4. An act with free fees is not in it.
		return panier === 3
			? { ...result("D3b", line.number, []), note: "unlimited" }
			: result("D3b", line.number, [], [], "code-not-listed");
	}

	const findings: Finding[] = [];
	if (standard !== null && standard.panier !== panier)
	{
		findings.push({ kind: "basket-differs", printed: panier, official: standard.panier });
	}

	// D3a already asks about "Aucun" printed in a basket that has a limit.
	const printedCents = valueOf(line.limitCents);
	if (typeof printedCents === "number" && printedCents !== officialCents)
	{
		findings.push({ kind: "limit-differs", printedCents, officialCents });
	}

	// When the quote prints the official limit, D3a already speaks of a fee above it.
	const covered = panier !== 3 && printedCents === officialCents;
	const feeCents = valueOf(line.feeCents);
	if (!covered && feeCents !== undefined && feeCents > officialCents)
	{
		findings.push({ kind: "above-official-limit", feeCents, officialCents });
	}

	// Basket 3 has no limit to print.
	const needed: readonly LineFieldName[] = panier === 3 ? ["feeCents"] : ["limitCents", "feeCents"];

	return result("D3b", line.number, findings, unconfirmed(line, needed));
}

/**
 * The base printed on the line against annex II, for the year of the quote. The annex gives
 * the bases of mainland France; overseas, a coefficient raises them.
 */
function officialBaseOf(line: QuoteLine, quoteDate: QuoteField<string>): QuoteCheck
{
	const code = valueOf(line.code);
	const base = valueOf(line.base);
	if (code === "HN" && base !== undefined)
	{
		// An act outside the nomenclature is not reimbursed, so it has no base.
		return typeof base === "number" && base > 0
			? result("D9", line.number, [{ kind: "base-outside-nomenclature", printedCents: base }])
			: { ...result("D9", line.number, []), note: "outside-nomenclature" };
	}

	const date = valueOf(quoteDate);
	if (code === undefined || base === undefined || date === undefined)
	{
		return result("D9", line.number, [], [
			...(code === undefined ? (["code"] as const) : []),
			...(base === undefined ? (["base"] as const) : []),
			...(date === undefined ? (["quoteDate"] as const) : []),
		]);
	}

	const year = Number(date.slice(0, 4));
	if (year < 2026)
	{
		return result("D9", line.number, [], [], "before-table");
	}

	const officialCents = officialBase(code, year);
	if (officialCents === null || officialCents === "conditional")
	{
		return result("D9", line.number, [], [], officialCents === null ? "base-not-listed" : "conditional");
	}

	// Some listed acts are paid back only for some patients or some indications.
	if (base === "NR")
	{
		return result("D9", line.number, [], [], "not-reimbursed");
	}

	return result(
		"D9",
		line.number,
		base === officialCents ? [] : [{ kind: "base-differs", printedCents: base, officialCents, year }],
	);
}

/**
 * The rest is the fee minus the amount paid back. The 2019 guide to the form by Les
 * Chirurgiens-Dentistes de France defines it so, and its worked examples follow it. The
 * official texts that were checked do not write the formula down.
 */
function arithmetic(line: QuoteLine): QuoteCheck
{
	const feeCents = valueOf(line.feeCents);
	const deviceCents = valueOf(line.deviceCents);
	const base = valueOf(line.base);
	const amoCents = paidBack(line);
	const restCents = valueOf(line.restCents);

	const findings: Finding[] = [];
	if (typeof base === "number" && amoCents !== undefined && amoCents > base)
	{
		findings.push({ kind: "paid-above-base", amoCents, baseCents: base });
	}

	if (base === "NR" && amoCents !== undefined && amoCents > 0)
	{
		findings.push({ kind: "paid-without-base", amoCents });
	}

	if (deviceCents !== undefined && feeCents !== undefined && deviceCents > feeCents)
	{
		findings.push({ kind: "device-above-fee", deviceCents, feeCents });
	}

	if (feeCents !== undefined && amoCents !== undefined && restCents !== undefined && restCents !== feeCents - amoCents)
	{
		findings.push({ kind: "rest-differs", expectedCents: feeCents - amoCents, foundCents: restCents });
	}

	return result("D4", line.number, findings, unconfirmed(line, amountsNeeded(line)));
}

/** A line concerns a medical device when it prices one or when its act is in the list. */
function material(line: QuoteLine): QuoteCheck[]
{
	const code = valueOf(line.code);
	const listed = code !== undefined && standardLimit(code, 2026) !== null;
	if (!listed && (valueOf(line.deviceCents) ?? 0) === 0)
	{
		return [];
	}

	if (line.material.status === "absent")
	{
		return [result("D7", line.number, [{ kind: "no-material" }])];
	}

	return [result("D7", line.number, [], unconfirmed(line, ["material"]))];
}

function validity(quote: DentalQuote, today: string): QuoteCheck
{
	if (quote.validUntil.status === "absent")
	{
		return result("D1", null, [{ kind: "no-validity" }]);
	}

	const validUntil = valueOf(quote.validUntil);
	if (validUntil === undefined)
	{
		return result("D1", null, [], ["validUntil"]);
	}

	// Dates written as YYYY-MM-DD sort as text in the order of the calendar.
	return result("D1", null, validUntil < today ? [{ kind: "expired", validUntil }] : []);
}

function baskets(quote: DentalQuote): { paid: boolean; unknown: boolean }
{
	const given = quote.lines.map((line) => valueOf(line.panier));

	return {
		// Baskets 2 and 3 can leave something to pay.
		paid: given.some((panier) => panier === 2 || panier === 3),
		unknown: given.includes(undefined),
	};
}

/** Whether a suitable alternative exists cannot be known here, so this only ever asks. */
function alternatives(quote: DentalQuote): QuoteCheck[]
{
	const { paid, unknown } = baskets(quote);
	if (!paid)
	{
		return unknown ? [result("D5", null, [], ["panier"])] : [];
	}

	if (quote.alternatives.status === "absent" || valueOf(quote.alternatives) === "no")
	{
		return [result("D5", null, [{ kind: "no-alternative" }])];
	}

	return [result("D5", null, [], valueOf(quote.alternatives) === undefined ? ["alternatives"] : [])];
}

function manufacture(quote: DentalQuote): QuoteCheck
{
	const findings: Finding[] = [];
	if (quote.madeIn.status === "absent")
	{
		findings.push({ kind: "no-manufacture-place" });
	}

	if (quote.subcontracting.status === "absent")
	{
		findings.push({ kind: "no-subcontracting-answer" });
	}

	if (valueOf(quote.subcontracting) === "unplaced")
	{
		findings.push({ kind: "subcontracting-without-place" });
	}

	const missing = (["madeIn", "subcontracting"] as const)
		.filter((name) => quote[name].status !== "confirmed" && quote[name].status !== "absent");

	return result("D6", null, findings, missing);
}

function totals(quote: DentalQuote): QuoteCheck
{
	if (quote.lines.length === 0)
	{
		return result("D4-total", null, [], [], "no-line");
	}

	const findings: Finding[] = [];
	const missing: (LineFieldName | DocumentFieldName)[] = [];
	for (const { total, part } of TOTALS)
	{
		const stated = valueOf(quote[total]);
		const parts = quote.lines.map((line) =>
		{
			if (part === "amoCents")
			{
				return paidBack(line);
			}

			const field: QuoteField<number | "NR"> = line[part];
			const value = valueOf(field);

			// An act that is not reimbursed adds nothing to the base.
			return value === "NR" ? 0 : value;
		});
		if (stated === undefined)
		{
			missing.push(total);
		}

		if (parts.includes(undefined))
		{
			missing.push(part);
		}
		else if (stated !== undefined)
		{
			const expectedCents = parts.reduce<number>((sum, value) => sum + (value ?? 0), 0);
			if (expectedCents !== stated)
			{
				findings.push({ kind: "total-differs", name: total, expectedCents, foundCents: stated });
			}
		}
	}

	return result("D4-total", null, findings, missing);
}

/** Whether a quote made in 2026 can still be used in 2027. Undefined while a date is unknown. */
function reachesNextYear(quote: DentalQuote): boolean | undefined
{
	const made = valueOf(quote.quoteDate);
	const until = valueOf(quote.validUntil);
	if ((made !== undefined && !made.startsWith("2026-")) || (until !== undefined && until <= "2026-12-31"))
	{
		return false;
	}

	return made === undefined || until === undefined ? undefined : true;
}

function unknownDates(quote: DentalQuote): DocumentFieldName[]
{
	return (["quoteDate", "validUntil"] as const).filter((name) => quote[name].status !== "confirmed");
}

/** No rate and no amount: the exact rules of 2027 are not computed here. */
function share(quote: DentalQuote): QuoteCheck[]
{
	const reaches = reachesNextYear(quote);
	const { paid, unknown } = baskets(quote);
	if (reaches === false || (!paid && !unknown))
	{
		return [];
	}

	if (reaches === true && paid)
	{
		return [result("D8-share", null, [{ kind: "share-changes" }])];
	}

	return [result("D8-share", null, [], [...unknownDates(quote), ...(paid ? [] : (["panier"] as const))])];
}

function fallingLimit(line: QuoteLine, quote: DentalQuote): QuoteCheck[]
{
	const reaches = reachesNextYear(quote);
	const code = valueOf(line.code);
	const panier = valueOf(line.panier);
	if (reaches === false || code === undefined || panier === 4)
	{
		return [];
	}

	const limitCents = standardLimit(code, 2026)?.cents;
	const nextCents = standardLimit(code, 2027)?.cents;
	if (limitCents === undefined || nextCents === undefined || nextCents >= limitCents)
	{
		return [];
	}

	const feeCents = valueOf(line.feeCents);
	if (feeCents !== undefined && feeCents <= nextCents)
	{
		return [];
	}

	if (reaches === true && panier !== undefined && feeCents !== undefined)
	{
		return [result("D8-limit", line.number, [{ kind: "limit-falls", feeCents, limitCents, nextCents }])];
	}

	return [result("D8-limit", line.number, [], [
		...unknownDates(quote),
		...(panier === undefined ? (["panier"] as const) : []),
		...(feeCents === undefined ? (["feeCents"] as const) : []),
	])];
}

/** The rules that read one line. */
export function checkLine(line: QuoteLine, quoteDate: QuoteField<string>): QuoteCheck[]
{
	return [
		completeness(line),
		...printedLimit(line),
		officialLimit(line, quoteDate),
		officialBaseOf(line, quoteDate),
		arithmetic(line),
		...material(line),
	];
}

/**
 * Every rule that applies, for the document first and then line by line. Only confirmed
 * values and marks of absence are used, so a gap is never reported as agreement.
 */
export function checkQuote(quote: DentalQuote, today: string): QuoteCheck[]
{
	return [
		validity(quote, today),
		...alternatives(quote),
		manufacture(quote),
		...(quote.lines.length === 0 ? [result("D2", null, [], [], "no-line")] : []),
		totals(quote),
		...share(quote),
		...quote.lines.flatMap((line) => [...checkLine(line, quote.quoteDate), ...fallingLimit(line, quote)]),
	];
}
