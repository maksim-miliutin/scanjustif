import { formatIsoDate } from "../../domain/documents/dates.ts";
import { formatCents } from "../../domain/documents/money.ts";
import type { HearingCheck, HearingFinding, HearingRuleId } from "../../domain/hearing/check.ts";
import { ADULT_LIMIT_CENTS, YOUNG_LIMIT_CENTS } from "../../domain/hearing/limits.ts";
import type { AidFieldName, DocumentFieldName, OfferItem } from "../../domain/hearing/types.ts";

export const HEARING_FIELD_LABELS: Record<DocumentFieldName | AidFieldName, string> = {
	issued: "Date du devis",
	validUntil: "Valable jusqu’au",
	prescribed: "Date de la prescription",
	group: "Âge du patient",
	offer: "Offre 100 % santé",
	suppliesCents: "Consommables, piles et accessoires",
	totalCents: "Total",
	amoCents: "Remboursement Sécurité sociale",
	amcCents: "Remboursement complémentaire",
	remainingCents: "Reste à charge",
	fitting: "Appareillage",
	previous: "Précédent appareillage",
	priceCents: "Prix TTC",
};

export const ITEM_TITLES: Record<OfferItem, string> = {
	right: "Oreille droite",
	left: "Oreille gauche",
	supplies: "Consommables, piles et accessoires",
};

const RULE_TITLES: Record<HearingRuleId, string> = {
	A1: "Validité du devis",
	A2: "Prescription",
	A3: "Offre 100 % santé",
	A4: "Prix limite",
	A5: "Renouvellement",
	A6: "Total",
	A7: "Reste à charge",
};

/** The title of a check in its group: an ear has its own group. */
export function checkTitle(check: HearingCheck): string
{
	return RULE_TITLES[check.ruleId];
}

/** Where a question is, in the list of all questions: the ear first, when there is one. */
export function checkContext(check: HearingCheck): string
{
	return check.item === null ? RULE_TITLES[check.ruleId] : `${ITEM_TITLES[check.item]}, ${RULE_TITLES[check.ruleId].toLowerCase()}`;
}

/** Questions to put to the audioprosthetist, ready to copy. */
const QUESTIONS: Record<HearingRuleId, string> = {
	A1: "Le devis doit être valable au moins deux mois. Jusqu’à quelle date l’est-il ?",
	A2: "La prescription est datée après le devis. Pouvez-vous vérifier les dates ?",
	A3: "Pouvez-vous me proposer une aide auditive 100 % santé, comme le prévoit le devis normalisé ?",
	A4: "Dans l’offre 100 % santé, ce prix dépasse le prix limite. Pouvez-vous le vérifier ?",
	A5: "Mon précédent appareil pour cette oreille a moins de quatre ans. Le nouveau sera-t-il remboursé ?",
	A6: "Le total ne correspond pas à la somme des prix. Pouvez-vous le vérifier ?",
	A7: "Le reste à charge ne correspond pas aux remboursements indiqués. Pouvez-vous le vérifier ?",
};

const EXPIRED_QUESTION = "Ce devis est-il toujours valable ? Jusqu’à quelle date ?";

const NO_PRESCRIPTION_QUESTION = "Le devis n’indique pas la date de la prescription médicale. Pouvez-vous l’ajouter ?";

const AGREEMENT: Record<HearingRuleId, string> = {
	A1: "Valable au moins deux mois, date non dépassée.",
	A2: "Prescription datée au plus tard le jour du devis.",
	A3: "Partie remplie.",
	A4: "Prix dans la limite de la classe I.",
	A5: "Pas de délai à attendre.",
	A6: "Le total correspond à la somme des prix saisis.",
	A7: "Le reste à charge correspond au total moins les remboursements.",
};

const REASONS: Record<NonNullable<HearingCheck["reason"]>, string> = {
	"no-line": "Aucun prix saisi dans l’offre 100 % santé : rien à comparer.",
	"before-table": "Devis antérieur au 1er janvier 2021, date des prix limites actuels : non comparé.",
};

const euros = (cents: number) => formatCents(cents, "EUR");

/** Whole euros, as the limits are told when the age is still to be typed. */
const wholeEuros = (cents: number) => `${(cents / 100).toLocaleString("fr-FR")} €`;

function describeFinding(finding: HearingFinding): string
{
	switch (finding.kind)
	{
		case "expired":
			return `Date de validité dépassée : ${formatIsoDate(finding.validUntil)}.`;
		case "short-validity":
			return `Validité de moins de deux mois : le devis devrait rester valable au moins jusqu’au ${formatIsoDate(finding.minimum)}.`;
		case "no-validity":
			return "Date de validité absente du devis.";
		case "no-prescription":
			return "Date de la prescription absente du devis : une aide auditive n’est remboursée que sur prescription médicale.";
		case "prescription-after":
			return `Prescription datée du ${formatIsoDate(finding.prescribed)}, après le devis.`;
		case "no-offer":
			return "Partie vide : l’audioprothésiste doit toujours proposer une aide auditive 100 % santé.";
		case "above-limit":
			return `Prix : ${euros(finding.priceCents)}. Prix limite par oreille ${
				finding.limitCents === ADULT_LIMIT_CENTS ? "à partir de 20 ans" : "avant 20 ans ou en cas de cécité"
			} : ${euros(finding.limitCents)}.`;
		case "above-highest-limit":
			return `Prix : ${euros(finding.priceCents)}. Le plus haut prix limite d’une aide 100 % santé est ${euros(finding.limitCents)}.`;
		case "early-renewal":
			return `Précédent appareil le ${formatIsoDate(finding.previous)} : un renouvellement est pris en charge à partir du ${
				formatIsoDate(finding.allowedFrom)
			}.`;
		case "total-differs":
			return `Total indiqué : ${euros(finding.foundCents)}. Somme des prix saisis : ${euros(finding.expectedCents)}.`;
		case "remaining-differs":
			return `Reste à charge indiqué : ${euros(finding.foundCents)}. Total moins les remboursements : ${euros(finding.expectedCents)}.`;
	}
}

export function describeCheck(check: HearingCheck): string
{
	const parts = check.findings.map(describeFinding);
	if (check.reason !== undefined)
	{
		parts.push(REASONS[check.reason]);
	}

	const names = check.missing.map((name) => HEARING_FIELD_LABELS[name]).join(", ");
	if (check.ruleId === "A4" && check.missing.length === 1 && check.missing[0] === "group")
	{
		parts.push(
			`Prix entre les prix limites de ${wholeEuros(ADULT_LIMIT_CENTS)} et de ${wholeEuros(YOUNG_LIMIT_CENTS)}. Pour comparer, saisissez : ${names}.`,
		);
	}
	else if (check.missing.length > 0)
	{
		parts.push(`${check.missing.length === 1 ? "Valeur manquante" : "Valeurs manquantes"} : ${names}.`);
	}

	return parts.length > 0 ? parts.join(" ") : AGREEMENT[check.ruleId];
}

export function questionFor(check: HearingCheck): string | null
{
	if (check.status !== "needs-review")
	{
		return null;
	}

	if (check.findings.some((finding) => finding.kind === "expired"))
	{
		return EXPIRED_QUESTION;
	}

	return check.findings.some((finding) => finding.kind === "no-prescription") ? NO_PRESCRIPTION_QUESTION : QUESTIONS[check.ruleId];
}
