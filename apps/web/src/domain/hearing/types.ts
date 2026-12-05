export type Ear = "right" | "left";

/** The first aid of this ear, or the renewal of an earlier one. */
export type Fitting = "first" | "renewal";

/** "young": under 20, or blind at any age. The price limit is then higher. */
export type AgeGroup = "adult" | "young";

/** The hearing aid of one ear in the 100 % santé offer. */
export type Aid = {
	fitting: Fitting | null;
	/** YYYY-MM-DD: the previous aid of this ear, given for a renewal. */
	previous: string | null;
	priceCents: number | null;
};

/** The priced lines of the 100 % santé part of the quote, in the order of the form. */
export type OfferItem = Ear | "supplies";

/** A hearing aid quote as the person typed it. Money is in whole cents; null when nothing was typed. */
export type HearingQuote = {
	/** YYYY-MM-DD. */
	issued: string | null;
	/** YYYY-MM-DD. */
	validUntil: string | null;
	/** The person marked the date of validity as not on the quote. */
	validityAbsent: boolean;
	/** YYYY-MM-DD: the medical prescription, required before any hearing aid. */
	prescribed: string | null;
	/** The person marked the date of the prescription as not on the quote. */
	prescriptionAbsent: boolean;
	group: AgeGroup | null;
	/** The person marked the 100 % santé part as empty. */
	offerAbsent: boolean;
	right: Aid;
	left: Aid;
	/** Consumables, batteries and accessories. */
	suppliesCents: number | null;
	/** Totals of the 100 % santé part. */
	totalCents: number | null;
	amoCents: number | null;
	amcCents: number | null;
	remainingCents: number | null;
};

export type AidFieldName = keyof Aid;

export type DocumentFieldName =
	| "issued"
	| "validUntil"
	| "prescribed"
	| "group"
	| "offer"
	| "suppliesCents"
	| "totalCents"
	| "amoCents"
	| "amcCents"
	| "remainingCents";
