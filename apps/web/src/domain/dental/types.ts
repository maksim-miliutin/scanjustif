import type { Field } from "../documents/types.ts";

/** "absent": the user saw that the quote does not give it. No program sets it. */
export type QuoteField<T> = Field<T> | { status: "absent" };

/** 1: 100 % Santé, 2: moderate, 3: free, 4: Complémentaire santé solidaire. */
export type Panier = 1 | 2 | 3 | 4;

/** "NR": the act is not reimbursed, so there is no base. */
export type Base = number | "NR";

/** "none": the quote prints "Aucun", which only basket 3 allows. */
export type Limit = number | "none";

export type MadeIn = "ue" | "hors-ue";

/** "unplaced": marked as partly subcontracted, without saying where. */
export type Subcontracting = "none" | "ue" | "hors-ue" | "unplaced";

export type Alternatives = "yes" | "no";

/** One line of the quote form. Money is in whole cents. */
export type QuoteLine = {
	/** Position on the form, from 1. */
	number: number;
	treatment: QuoteField<string>;
	tooth: QuoteField<string>;
	/** CCAM or NGAP code without spaces, or HN. */
	code: QuoteField<string>;
	nature: QuoteField<string>;
	material: QuoteField<string>;
	panier: QuoteField<Panier>;
	/** Fee limit printed on the quote. */
	limitCents: QuoteField<Limit>;
	feeCents: QuoteField<number>;
	/** Sale price of the device, a part of the fee. */
	deviceCents: QuoteField<number>;
	base: QuoteField<Base>;
	/** Paid back by Assurance Maladie. */
	amoCents: QuoteField<number>;
	restCents: QuoteField<number>;
};

export type DentalQuote = {
	/** YYYY-MM-DD */
	quoteDate: QuoteField<string>;
	/** YYYY-MM-DD */
	validUntil: QuoteField<string>;
	madeIn: QuoteField<MadeIn>;
	subcontracting: QuoteField<Subcontracting>;
	alternatives: QuoteField<Alternatives>;
	totalFeeCents: QuoteField<number>;
	totalBaseCents: QuoteField<number>;
	totalAmoCents: QuoteField<number>;
	totalRestCents: QuoteField<number>;
	/** Filled lines only. */
	lines: readonly QuoteLine[];
};

export type LineFieldName = Exclude<keyof QuoteLine, "number">;

export type DocumentFieldName = Exclude<keyof DentalQuote, "lines">;
