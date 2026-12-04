export type LensDesign = "unifocal" | "multifocal" | "progressive";

/** One lens of the 100 % santé offer. Powers are in hundredths of a dioptre, as on the prescription. */
export type Lens = {
	design: LensDesign | null;
	sphere: number | null;
	cylinder: number | null;
	priceCents: number | null;
};

export type Side = "right" | "left";

/** The priced lines of the 100 % santé part of the quote, in the order of the form. */
export type OfferItem = "frame" | Side | "adaptation" | "pairing" | "supplements";

/** An optical quote as the person typed it. Money is in whole cents; null when nothing was typed. */
export type OpticalQuote = {
	/** YYYY-MM-DD. */
	issued: string | null;
	/** YYYY-MM-DD. */
	validUntil: string | null;
	/** The person marked the date of validity as not on the quote. */
	validityAbsent: boolean;
	/** The person marked the 100 % santé part as empty. */
	offerAbsent: boolean;
	frameCents: number | null;
	right: Lens;
	left: Lens;
	adaptationCents: number | null;
	pairingCents: number | null;
	supplementsCents: number | null;
	/** Totals of the 100 % santé part. */
	subtotalCents: number | null;
	amoCents: number | null;
	amcCents: number | null;
	remainingCents: number | null;
};

export type LensFieldName = keyof Lens;

export type DocumentFieldName =
	| "issued"
	| "validUntil"
	| "offer"
	| "frameCents"
	| "adaptationCents"
	| "pairingCents"
	| "supplementsCents"
	| "subtotalCents"
	| "amoCents"
	| "amcCents"
	| "remainingCents";
