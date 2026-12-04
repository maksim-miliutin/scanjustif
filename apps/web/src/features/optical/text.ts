import { formatIsoDate } from "../../domain/documents/dates.ts";
import { formatCents } from "../../domain/documents/money.ts";
import type { OpticalCheck, OpticalFinding, OpticalRuleId } from "../../domain/optical/check.ts";
import type { DocumentFieldName, LensDesign, LensFieldName, OfferItem } from "../../domain/optical/types.ts";

export const OPTICAL_FIELD_LABELS: Record<DocumentFieldName | LensFieldName, string> = {
	issued: "Date du devis",
	validUntil: "Valable jusqu’au",
	offer: "Offre 100 % santé",
	frameCents: "Monture",
	adaptationCents: "Prestation d’adaptation",
	pairingCents: "Prestation d’appairage",
	supplementsCents: "Suppléments",
	subtotalCents: "Sous-total",
	amoCents: "Remboursement Sécurité sociale",
	amcCents: "Remboursement complémentaire",
	remainingCents: "Reste à charge",
	design: "Type de verre",
	sphere: "Sphère",
	cylinder: "Cylindre",
	priceCents: "Prix TTC",
};

export const DESIGN_NAMES: Record<LensDesign, string> = {
	unifocal: "unifocal",
	multifocal: "multifocal",
	progressive: "progressif",
};

const ITEM_TITLES: Record<OfferItem, string> = {
	frame: "Monture",
	right: "Verre droit",
	left: "Verre gauche",
	adaptation: "Prestation d’adaptation",
	pairing: "Prestation d’appairage",
	supplements: "Suppléments",
};

const RULE_TITLES: Record<OpticalRuleId, string> = {
	O1: "Validité du devis",
	O2: "Offre 100 % santé",
	O3: "Prix limite",
	O4: "Sous-total",
	O5: "Reste à charge",
};

/** A price limit is told by the line it is about. */
export function checkTitle(check: OpticalCheck): string
{
	return check.ruleId === "O3" && check.item !== null ? ITEM_TITLES[check.item] : RULE_TITLES[check.ruleId];
}

/** Questions to put to the optician, ready to copy. */
const QUESTIONS: Record<OpticalRuleId, string> = {
	O1: "Le devis doit être valable au moins deux mois. Jusqu’à quelle date l’est-il ?",
	O2: "Pouvez-vous me proposer un équipement 100 % santé, comme le prévoit le devis normalisé ?",
	O3: "Dans l’offre 100 % santé, ce prix dépasse le prix limite. Pouvez-vous le vérifier ?",
	O4: "Le sous-total ne correspond pas à la somme des prix. Pouvez-vous le vérifier ?",
	O5: "Le reste à charge ne correspond pas aux remboursements indiqués. Pouvez-vous le vérifier ?",
};

const EXPIRED_QUESTION = "Ce devis est-il toujours valable ? Jusqu’à quelle date ?";

const AGREEMENT: Record<OpticalRuleId, string> = {
	O1: "Valable au moins deux mois, date non dépassée.",
	O2: "Partie remplie.",
	O3: "Prix dans la limite de la classe A.",
	O4: "Le sous-total correspond à la somme des prix saisis.",
	O5: "Le reste à charge correspond au sous-total moins les remboursements.",
};

const REASONS: Record<NonNullable<OpticalCheck["reason"]>, string> = {
	"no-line": "Aucun prix saisi dans l’offre 100 % santé : rien à comparer.",
	"before-table": "Devis antérieur au 1er janvier 2020, début de l’offre 100 % santé : non comparé.",
};

const LIMIT_NAMES: Record<OfferItem, string> = {
	frame: "d’une monture 100 % santé",
	right: "de ce verre pour cette correction",
	left: "de ce verre pour cette correction",
	adaptation: "de l’adaptation",
	pairing: "de l’appairage, selon le niveau",
	supplements: "",
};

const euros = (cents: number) => formatCents(cents, "EUR");

function describeFinding(finding: OpticalFinding, item: OfferItem | null): string
{
	switch (finding.kind)
	{
		case "expired":
			return `Date de validité dépassée : ${formatIsoDate(finding.validUntil)}.`;
		case "short-validity":
			return `Validité de moins de deux mois : le devis devrait rester valable au moins jusqu’au ${formatIsoDate(finding.minimum)}.`;
		case "no-validity":
			return "Date de validité absente du devis.";
		case "no-offer":
			return "Partie vide : l’opticien doit toujours proposer un équipement 100 % santé.";
		case "above-limit":
			return `Prix : ${euros(finding.priceCents)}. Prix limite ${item === null ? "" : LIMIT_NAMES[item]} : ${euros(finding.limitCents)}.`;
		case "above-design-limit":
			return `Prix : ${euros(finding.priceCents)}. Le plus haut prix limite d’un verre ${DESIGN_NAMES[finding.design]} est ${euros(finding.limitCents)}.`;
		case "subtotal-differs":
			return `Sous-total indiqué : ${euros(finding.foundCents)}. Somme des prix saisis : ${euros(finding.expectedCents)}.`;
		case "remaining-differs":
			return `Reste à charge indiqué : ${euros(finding.foundCents)}. Sous-total moins les remboursements : ${euros(finding.expectedCents)}.`;
	}
}

const CORRECTION: readonly (DocumentFieldName | LensFieldName)[] = ["sphere", "cylinder"];

export function describeCheck(check: OpticalCheck): string
{
	const parts = check.findings.map((finding) => describeFinding(finding, check.item));
	if (check.reason !== undefined)
	{
		parts.push(REASONS[check.reason]);
	}

	const names = check.missing.map((name) => OPTICAL_FIELD_LABELS[name]).join(", ");
	if (check.missing.length > 0 && check.missing.every((name) => CORRECTION.includes(name)))
	{
		parts.push(`Prix entre les prix limites possibles de ce type de verre. Pour comparer, saisissez : ${names}.`);
	}
	else if (check.missing.length > 0)
	{
		parts.push(`${check.missing.length === 1 ? "Valeur manquante" : "Valeurs manquantes"} : ${names}.`);
	}

	return parts.length > 0 ? parts.join(" ") : AGREEMENT[check.ruleId];
}

export function questionFor(check: OpticalCheck): string | null
{
	if (check.status !== "needs-review")
	{
		return null;
	}

	return check.findings.some((finding) => finding.kind === "expired") ? EXPIRED_QUESTION : QUESTIONS[check.ruleId];
}
