/** One line of an invoice. Money is in whole cents; null when nothing was typed. */
export type InvoiceLine = {
	/** Position on the form, from 1. */
	number: number;
	label: string | null;
	amountCents: number | null;
};

export type Invoice = {
	/** YYYY-MM-DD: the day of care, or the first day of a stay. */
	admission: string | null;
	/** YYYY-MM-DD: the last day of a stay. */
	discharge: string | null;
	/** Whether the stay was in a psychiatry ward. Null until answered. */
	psychiatry: boolean | null;
	totalCents: number | null;
	/** Filled lines only. */
	lines: readonly InvoiceLine[];
};

export type LineFieldName = Exclude<keyof InvoiceLine, "number">;

export type DocumentFieldName = Exclude<keyof Invoice, "lines">;
