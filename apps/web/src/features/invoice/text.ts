import { formatCents } from "../../domain/documents/money.ts";
import type { InvoiceCheck, InvoiceFinding, InvoiceRuleId } from "../../domain/invoice/check.ts";
import type { ExtraFee, OnRequest } from "../../domain/invoice/labels.ts";
import type { DocumentFieldName, Invoice, LineFieldName } from "../../domain/invoice/types.ts";

export const INVOICE_FIELD_LABELS: Record<LineFieldName | DocumentFieldName, string> = {
	admission: "Date d’entrée ou des soins",
	discharge: "Date de sortie",
	psychiatry: "Service de psychiatrie",
	totalCents: "Total indiqué",
	label: "Libellé",
	amountCents: "Montant",
};

export const INVOICE_RULE_TITLES: Record<InvoiceRuleId, string> = {
	F1: "Frais hors soins",
	F2: "Prestation sur demande",
	F3: "Forfait journalier",
	F4: "Participation forfaitaire",
	F5: "Total",
};

/** As the DGCCRF names them. */
const FEES: Record<ExtraFee, string> = {
	file: "frais de dossier ou frais administratifs",
	appointment: "frais de prise de rendez-vous",
	cancellation: "frais d’annulation de rendez-vous",
	sending: "frais d’envoi",
	report: "frais de remise du compte rendu ou des résultats",
	archive: "frais d’archivage",
	"third-party": "supplément pour tiers payant",
};

const SERVICES: Record<OnRequest, string> = {
	room: "Chambre particulière : facturable seulement si vous l’avez demandée et si votre état de santé ne l’imposait pas.",
	media: "Télévision, téléphone ou internet : facturable seulement si vous l’avez demandé.",
	companion: "Hébergement ou repas d’un accompagnant : facturable seulement si vous l’avez demandé.",
	comfort: "Prestation de confort : facturable seulement si vous l’avez demandée.",
};

/** Questions to put to the professional or the establishment, ready to copy. */
const QUESTIONS: Record<InvoiceRuleId, string> = {
	F1: "À quoi correspond cette somme ? D’après la DGCCRF, ce type de frais ne peut pas être facturé en plus des soins.",
	F2: "Pouvez-vous me montrer ma demande écrite pour cette prestation ?",
	F3: "Le forfait journalier facturé compte plus de jours que mon séjour. Pouvez-vous le vérifier ?",
	F4: "Cette participation forfaitaire dépasse le plafond. Pouvez-vous la vérifier ?",
	F5: "Le total ne correspond pas à la somme des lignes. Pouvez-vous le vérifier ?",
};

function fittingQuestion(finding: InvoiceFinding): string | null
{
	if (finding.kind === "on-request" && finding.service === "room")
	{
		return "Pouvez-vous me montrer ma demande écrite de chambre particulière ?";
	}

	return finding.kind === "daily-not-multiple" ? "Combien de jours de forfait journalier sont facturés, et à quel tarif ?" : null;
}

const AGREEMENT: Record<InvoiceRuleId, string> = {
	F1: "",
	F2: "",
	F3: "Montant compatible avec la durée du séjour et le tarif de chaque jour.",
	F4: "Montant dans la limite du plafond.",
	F5: "Le total correspond à la somme des lignes.",
};

const REASONS: Record<NonNullable<InvoiceCheck["reason"]>, string> = {
	"no-line": "Aucune ligne saisie : rien à comparer.",
	"before-table": "Date antérieure aux montants connus de l’application : non comparé.",
};

const euros = (cents: number) => formatCents(cents, "EUR");

function describeFinding(finding: InvoiceFinding): string
{
	switch (finding.kind)
	{
		case "extra-fee":
			return `Libellé proche de frais que la DGCCRF cite comme non facturables en plus des soins : ${FEES[finding.fee]}.`;
		case "on-request":
			return SERVICES[finding.service];
		case "daily-above-stay":
			return `Forfait journalier de ${euros(finding.amountCents)}, pour un séjour de ${finding.days} jours : ${euros(finding.maxCents)} au plus, jour de sortie compris.`;
		case "daily-not-multiple":
			return `Forfait journalier de ${euros(finding.amountCents)} : ce n’est pas un nombre entier de jours à ${euros(finding.rateCents)}.`;
		case "flat-above-cap":
			return `Participation forfaitaire de ${euros(finding.amountCents)}, au-dessus du plafond de ${euros(finding.capCents)}.`;
		case "total-differs":
			return `Total indiqué : ${euros(finding.foundCents)}. Somme des lignes : ${euros(finding.expectedCents)}.`;
	}
}

export function describeCheck(check: InvoiceCheck): string
{
	const parts = check.findings.map(describeFinding);
	if (check.reason !== undefined)
	{
		parts.push(REASONS[check.reason]);
	}

	if (check.missing.length > 0)
	{
		const start = check.missing.length === 1 ? "Valeur manquante" : "Valeurs manquantes";
		parts.push(`${start} : ${check.missing.map((name) => INVOICE_FIELD_LABELS[name]).join(", ")}.`);
	}

	return parts.length > 0 ? parts.join(" ") : AGREEMENT[check.ruleId];
}

export function questionFor(check: InvoiceCheck): string | null
{
	if (check.status !== "needs-review")
	{
		return null;
	}

	const fitting = check.findings.map(fittingQuestion).find((each) => each !== null);

	return fitting ?? QUESTIONS[check.ruleId];
}

/** Heading of the results of one line, or of the whole invoice. */
export function groupTitle(line: number | null, invoice: Invoice): string
{
	if (line === null)
	{
		return "Facture";
	}

	const label = invoice.lines.find((each) => each.number === line)?.label;

	return label === null || label === undefined ? `Ligne ${line}` : `Ligne ${line} · ${label}`;
}

/** Said under the result, so that a line without result is not taken for a line found right. */
export function uncheckedNotice(count: number): string | null
{
	if (count === 0)
	{
		return null;
	}

	return count === 1
		? "1 ligne n’est reconnue par aucun contrôle : elle n’a pas été comparée."
		: `${count} lignes ne sont reconnues par aucun contrôle : elles n’ont pas été comparées.`;
}
