import type { Entry } from "../domain/documents/entry.ts";
import { emptyHearingEntry, type HearingEntry } from "../domain/hearing/review.ts";

const typed = (text: string): Entry => ({ text, absent: false });

/** An invented pair of hearing aids for an adult. The screen labels it "Fictif". */
export function exampleHearingQuote(): HearingEntry
{
	const blank = emptyHearingEntry();

	return {
		document: {
			...blank.document,
			issued: typed("2026-11-20"),
			validUntil: typed("2027-01-20"),
			prescribed: typed("2026-11-06"),
			group: typed("adult"),
			// Batteries, counted in the total but not compared.
			suppliesCents: typed("18,00"),
			totalCents: typed("1 958,00"),
			amoCents: typed("480,00"),
			amcCents: typed("1 438,00"),
			remainingCents: typed("40,00"),
		},
		// Four years and more after the previous aid of this ear.
		right: { fitting: typed("renewal"), previous: typed("2022-10-12"), priceCents: typed("950,00") },
		// Above the limit of 950 euros for an adult.
		left: { fitting: typed("first"), previous: typed(""), priceCents: typed("990,00") },
	};
}
