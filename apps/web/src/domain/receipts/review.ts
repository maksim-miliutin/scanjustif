import { isIsoDate } from "../documents/dates.ts";
import { formatCents, parseAmountInput } from "../documents/money.ts";
import type { Candidate, Field, FieldSource } from "../documents/types.ts";
import type { ReceiptDraft, ReceiptFieldName } from "./types.ts";

/** What the form holds: one string per field, empty when unknown. */
export type ReceiptInputs = Record<ReceiptFieldName, string>;

export type Confirmation = {
	receipt: ReceiptDraft;
	/** Fields whose text could not be read, in form order. */
	invalid: ReceiptFieldName[];
};

export type Proposal = { input: string; source: FieldSource };

export type Origin = "document" | "corrected" | "manual" | "default";

/** Offered when a document names no currency. The user confirms it like any other value. */
export const DEFAULT_CURRENCY = "EUR";

export function emptyDraft(): ReceiptDraft
{
	const missing = { status: "missing" } as const;

	return {
		merchant: missing,
		purchaseDate: missing,
		totalCents: missing,
		currency: missing,
		subtotalCents: missing,
		discountCents: missing,
		tenderedCents: missing,
		cardCents: missing,
		changeCents: missing,
	};
}

function valuesOf<T>(field: Field<T>): readonly Candidate<T>[]
{
	if (field.status === "missing")
	{
		return [];
	}

	return field.status === "needs-review" ? field.candidates : [{ value: field.value, source: field.source }];
}

export function proposalsFor(draft: ReceiptDraft, name: ReceiptFieldName): Proposal[]
{
	const field: Field<string | number> = draft[name];

	return valuesOf(field).map(({ value, source }) => ({
		input: typeof value === "number" ? formatCents(value) : value,
		source,
	}));
}

export function initialInputs(draft: ReceiptDraft): ReceiptInputs
{
	const input = (name: ReceiptFieldName) =>
	{
		const status = draft[name].status;

		return status === "suggested" || status === "confirmed" ? (proposalsFor(draft, name)[0]?.input ?? "") : "";
	};

	// A currency the document disputes stays empty. Only a missing one gets the default.
	const currency = draft.currency.status === "missing" ? DEFAULT_CURRENCY : input("currency");

	return {
		merchant: input("merchant"),
		purchaseDate: input("purchaseDate"),
		totalCents: input("totalCents"),
		currency,
		subtotalCents: input("subtotalCents"),
		discountCents: input("discountCents"),
		tenderedCents: input("tenderedCents"),
		cardCents: input("cardCents"),
		changeCents: input("changeCents"),
	};
}

function parseCurrency(text: string): string | null
{
	const code = text === "€" ? "EUR" : text.toUpperCase();

	return /^[A-Z]{3}$/.test(code) ? code : null;
}

/**
 * Turns the form into confirmed fields. A value equal to a proposal keeps its source.
 * A dispute left unanswered stays disputed, so that it is never counted as absent.
 */
export function confirmReceipt(draft: ReceiptDraft, inputs: ReceiptInputs): Confirmation
{
	const invalid: ReceiptFieldName[] = [];

	function confirm<T>(name: ReceiptFieldName, before: Field<T>, parse: (text: string) => T | null): Field<T>
	{
		const text = inputs[name].trim();
		if (text === "")
		{
			return before.status === "needs-review" ? before : { status: "missing" };
		}

		const value = parse(text);
		if (value === null)
		{
			invalid.push(name);

			return { status: "missing" };
		}

		const proposed = valuesOf(before).find((candidate) => candidate.value === value);

		return { status: "confirmed", value, source: proposed?.source ?? { kind: "manual" } };
	}

	const amount = (name: ReceiptFieldName, before: Field<number>) => confirm(name, before, parseAmountInput);

	const receipt: ReceiptDraft = {
		merchant: confirm("merchant", draft.merchant, (text) => text),
		purchaseDate: confirm("purchaseDate", draft.purchaseDate, (text) => (isIsoDate(text) ? text : null)),
		totalCents: amount("totalCents", draft.totalCents),
		currency: confirm("currency", draft.currency, parseCurrency),
		subtotalCents: amount("subtotalCents", draft.subtotalCents),
		discountCents: amount("discountCents", draft.discountCents),
		tenderedCents: amount("tenderedCents", draft.tenderedCents),
		cardCents: amount("cardCents", draft.cardCents),
		changeCents: amount("changeCents", draft.changeCents),
	};

	return { receipt, invalid };
}

/** "preset" is the value the form offered by itself for a field the document left empty. */
export function fieldOrigin<T>(before: Field<T>, after: Field<T>, preset?: T): Origin
{
	if (after.status === "confirmed" && after.source.kind === "document")
	{
		return "document";
	}

	if (before.status !== "missing")
	{
		return "corrected";
	}

	return after.status === "confirmed" && after.value === preset ? "default" : "manual";
}
