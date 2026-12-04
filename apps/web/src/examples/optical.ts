import type { Entry } from "../domain/documents/entry.ts";
import { emptyOpticalEntry, type OpticalEntry } from "../domain/optical/review.ts";

const typed = (text: string): Entry => ({ text, absent: false });

/** An invented pair of progressive glasses. The screen labels it "Fictif". */
export function exampleOpticalQuote(): OpticalEntry
{
	const blank = emptyOpticalEntry();

	return {
		document: {
			...blank.document,
			issued: typed("2026-11-20"),
			validUntil: typed("2027-02-20"),
			frameCents: typed("30,00"),
			// A tinted lens, counted in the subtotal but not compared.
			supplementsCents: typed("5,00"),
			subtotalCents: typed("235,00"),
			amoCents: typed("40,50"),
			amcCents: typed("184,50"),
			remainingCents: typed("10,00"),
		},
		right: { design: typed("progressive"), sphere: typed("-2,50"), cylinder: typed("+0,75"), priceCents: typed("95,00") },
		// -3,00 (-0,50) is -3,50 (+0,50): its limit is 95 euros.
		left: { design: typed("progressive"), sphere: typed("-3,00"), cylinder: typed("-0,50"), priceCents: typed("105,00") },
	};
}
