import type { AgeGroup } from "./types.ts";

/**
 * Price limits (PLV, prix limites de vente) of class I hearing aids, the 100 % santé offer,
 * for one ear, in cents. They are those of ameli: the page for professionals of 4 October
 * 2023 and the page for patients of 20 February 2026, in force since 1 January 2021. The LPP
 * list of 2 December 2026 prints the same amounts, pages 1127 to 1128.
 * https://www.ameli.fr/assure/remboursements/rembourse/soins-protheses-dentaires-optique-audition/protheses-auditives
 * https://www.ameli.fr/professionnel-de-la-lpplatm/exercice-professionnel/facturation/aide-auditive-dans-le-cadre-du-100-sante
 */
export const HEARING_LIMITS_CHECKED_ON = "2026-12-05";

/** First day of the limits of today. */
export const HEARING_LIMITS_FROM = "2021-01-01";

/** From the 20th birthday. */
export const ADULT_LIMIT_CENTS = 95000;

/** Before the 20th birthday, or for a blind person at any age. */
export const YOUNG_LIMIT_CENTS = 140000;

/**
 * An aid is paid for again only four years after the previous one, ear by ear. Ameli counts
 * from the bill of the previous aid to that of the new one.
 */
export const RENEWAL_MONTHS = 48;

export function aidLimit(group: AgeGroup): number
{
	return group === "adult" ? ADULT_LIMIT_CENTS : YOUNG_LIMIT_CENTS;
}
