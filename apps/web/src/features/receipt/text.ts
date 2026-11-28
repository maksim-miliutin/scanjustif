import { formatIsoDate } from "../../domain/documents/dates.ts";
import { formatCents } from "../../domain/documents/money.ts";
import type { ReceiptCheck, ReceiptRuleId } from "../../domain/receipts/check.ts";
import type { Origin } from "../../domain/receipts/review.ts";
import type { ReceiptFieldName } from "../../domain/receipts/types.ts";

export const FIELD_LABELS: Record<ReceiptFieldName, string> = {
	merchant: "Commerçant",
	purchaseDate: "Date d’achat",
	totalCents: "Total TTC",
	currency: "Devise",
	subtotalCents: "Sous-total",
	discountCents: "Remise",
	tenderedCents: "Montant remis (espèces, chèque, titres)",
	cardCents: "Payé par carte",
	changeCents: "Monnaie rendue",
};

export const ORIGIN_LABELS: Record<Origin, string> = {
	document: "Lu sur le document",
	corrected: "Corrigé par vous",
	manual: "Saisi par vous",
	default: "Euro par défaut",
};

const RULE_LABELS: Record<ReceiptRuleId, string> = {
	total: "Total",
	"cash-change": "Paiement et monnaie rendue",
	"subtotal-discount": "Sous-total et remise",
};

export function displayValue(name: ReceiptFieldName, value: string | number, currency: string | null): string
{
	if (typeof value === "number")
	{
		return formatCents(value, currency);
	}

	return name === "purchaseDate" ? formatIsoDate(value) : value;
}

export function describeCheck(check: ReceiptCheck, currency: string | null): string
{
	const title = `${RULE_LABELS[check.ruleId]} :`;
	if (check.status === "incomplete")
	{
		const names = check.missing.map((name) => FIELD_LABELS[name]).join(", ");

		return `${title} informations manquantes (${names}).`;
	}

	const expected = formatCents(check.expectedCents, currency);
	const found = formatCents(check.foundCents, currency);
	if (check.status === "consistent")
	{
		return `${title} cohérent. Attendu ${expected}, trouvé ${found}.`;
	}

	const gap = formatCents(Math.abs(check.expectedCents - check.foundCents), currency);

	return `${title} à vérifier. Attendu ${expected}, trouvé ${found}, écart ${gap}.`;
}
