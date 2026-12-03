import type { CheckStatus } from "../documents/types.ts";
import { kindOfLabel, type ExtraFee, type OnRequest } from "./labels.ts";
import { dailyFee, flatParticipationCap } from "./rates.ts";
import type { DocumentFieldName, Invoice, InvoiceLine, LineFieldName } from "./types.ts";

export type InvoiceRuleId = "F1" | "F2" | "F3" | "F4" | "F5";

export type InvoiceFinding =
	| { kind: "extra-fee"; fee: ExtraFee }
	| { kind: "on-request"; service: OnRequest }
	| { kind: "daily-above-stay"; amountCents: number; days: number; maxCents: number }
	| { kind: "daily-not-multiple"; amountCents: number; rateCents: number }
	| { kind: "flat-above-cap"; amountCents: number; capCents: number }
	| { kind: "total-differs"; expectedCents: number; foundCents: number };

export type InvoiceCheck = {
	ruleId: InvoiceRuleId;
	status: Exclude<CheckStatus, "read-only">;
	/** Number of the line, or null for the invoice as a whole. */
	line: number | null;
	/** What to ask about. */
	findings: readonly InvoiceFinding[];
	/** Values that were needed and were not typed. */
	missing: readonly (LineFieldName | DocumentFieldName)[];
	/** Why nothing could be compared although no named value is missing. */
	reason?: "no-line" | "before-table";
};

/** A finding wins over a gap, and a gap wins over agreement. */
function result(
	ruleId: InvoiceRuleId,
	line: number | null,
	findings: readonly InvoiceFinding[],
	missing: InvoiceCheck["missing"] = [],
	reason?: InvoiceCheck["reason"],
): InvoiceCheck
{
	const open = missing.length > 0 || reason !== undefined;
	const status = findings.length > 0 ? "needs-review" : open ? "incomplete" : "consistent";

	return { ruleId, status, line, findings, missing, ...(reason === undefined ? {} : { reason }) };
}

/** Every day from the first to the last, both included. */
function daysOf(first: string, last: string): string[]
{
	const days: string[] = [];
	for (let day = new Date(`${first}T00:00:00Z`); day.toISOString().slice(0, 10) <= last; day.setUTCDate(day.getUTCDate() + 1))
	{
		days.push(day.toISOString().slice(0, 10));
	}

	return days;
}

/** The fee is due for each day of the stay, the day of discharge included. Fewer days is no question: exemptions exist. */
function dailyFeeOf(line: InvoiceLine, invoice: Invoice): InvoiceCheck
{
	const { amountCents } = line;
	const { admission, discharge, psychiatry } = invoice;
	if (amountCents === null || admission === null || discharge === null || psychiatry === null)
	{
		return result("F3", line.number, [], [
			...(amountCents === null ? (["amountCents"] as const) : []),
			...(admission === null ? (["admission"] as const) : []),
			...(discharge === null ? (["discharge"] as const) : []),
			...(psychiatry === null ? (["psychiatry"] as const) : []),
		]);
	}

	const fees = daysOf(admission, discharge).map((day) => dailyFee(day, psychiatry));
	if (fees.includes(null))
	{
		return result("F3", line.number, [], [], "before-table");
	}

	const perDay = fees as number[];
	const maxCents = perDay.reduce((sum, fee) => sum + fee, 0);
	if (amountCents > maxCents)
	{
		return result("F3", line.number, [{ kind: "daily-above-stay", amountCents, days: perDay.length, maxCents }]);
	}

	// Across a change of amount, any mix of the two fees can be right.
	const rateCents = perDay[0]!;
	if (perDay.every((fee) => fee === rateCents) && amountCents % rateCents !== 0)
	{
		return result("F3", line.number, [{ kind: "daily-not-multiple", amountCents, rateCents }]);
	}

	return result("F3", line.number, []);
}

/** Once the act is done the cap applies, so the last day of the stay is the one that counts. */
function flatParticipationOf(line: InvoiceLine, invoice: Invoice): InvoiceCheck
{
	const { amountCents } = line;
	const day = invoice.discharge ?? invoice.admission;
	if (amountCents === null || day === null)
	{
		return result("F4", line.number, [], [
			...(amountCents === null ? (["amountCents"] as const) : []),
			...(day === null ? (["admission"] as const) : []),
		]);
	}

	const capCents = flatParticipationCap(day);
	if (capCents === null)
	{
		return result("F4", line.number, [], [], "before-table");
	}

	return result("F4", line.number, amountCents > capCents ? [{ kind: "flat-above-cap", amountCents, capCents }] : []);
}

/** At most one rule reads a line, the one its label calls for. */
function checkLine(line: InvoiceLine, invoice: Invoice): InvoiceCheck[]
{
	const found = kindOfLabel(line.label ?? "");
	switch (found.kind)
	{
		case "daily-fee":
			return [dailyFeeOf(line, invoice)];
		case "flat-participation":
			return [flatParticipationOf(line, invoice)];
		case "extra-fee":
			return [result("F1", line.number, [{ kind: "extra-fee", fee: found.fee }])];
		case "on-request":
			return [result("F2", line.number, [{ kind: "on-request", service: found.service }])];
		case "other":
			return [];
	}
}

function total(invoice: Invoice): InvoiceCheck
{
	if (invoice.lines.length === 0)
	{
		return result("F5", null, [], [], "no-line");
	}

	const amounts = invoice.lines.map((line) => line.amountCents);
	const missing = [
		...(invoice.totalCents === null ? (["totalCents"] as const) : []),
		...(amounts.includes(null) ? (["amountCents"] as const) : []),
	];
	if (invoice.totalCents === null || amounts.includes(null))
	{
		return result("F5", null, [], missing);
	}

	const expectedCents = amounts.reduce<number>((sum, cents) => sum + (cents ?? 0), 0);
	const foundCents = invoice.totalCents;

	return result("F5", null, expectedCents === foundCents ? [] : [{ kind: "total-differs", expectedCents, foundCents }]);
}

/**
 * The total first, then the lines whose label one of the rules knows. A line that none
 * knows gets no result: nothing in it was compared.
 */
export function checkInvoice(invoice: Invoice): InvoiceCheck[]
{
	return [total(invoice), ...invoice.lines.flatMap((line) => checkLine(line, invoice))];
}
