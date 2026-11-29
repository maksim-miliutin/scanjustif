import type { Field } from "../documents/types.ts";

/** Money fields are whole cents. A missing amount is not zero. */
export type ReceiptDraft = {
	merchant: Field<string>;
	/** YYYY-MM-DD */
	purchaseDate: Field<string>;
	totalCents: Field<number>;
	/** Three-letter code such as EUR. */
	currency: Field<string>;
	subtotalCents: Field<number>;
	discountCents: Field<number>;
	/** Cash, cheques and meal vouchers handed over. */
	tenderedCents: Field<number>;
	cardCents: Field<number>;
	changeCents: Field<number>;
};

export type ReceiptFieldName = keyof ReceiptDraft;
