import { formatIsoDate } from "../../domain/documents/dates.ts";
import { formatCents } from "../../domain/documents/money.ts";
import type { Finding, QuoteCheck, RuleId, TotalName } from "../../domain/dental/check.ts";
import type { DentalQuote, DocumentFieldName, LineFieldName } from "../../domain/dental/types.ts";
import type { PagesProgress } from "../../integrations/ocr/reader.ts";

export const FIELD_LABELS: Record<LineFieldName | DocumentFieldName, string> = {
	quoteDate: "Date du devis",
	validUntil: "Valable jusqu’au",
	madeIn: "Lieu de fabrication",
	subcontracting: "Sous-traitance",
	alternatives: "Alternatives 100 % Santé ou à reste à charge modéré",
	totalFeeCents: "Total des honoraires",
	totalBaseCents: "Total des bases de remboursement",
	totalAmoCents: "Total remboursé",
	totalRestCents: "Total non remboursé",
	treatment: "N° de traitement",
	tooth: "Dent ou localisation",
	code: "Code de l’acte (CCAM, NGAP ou HN)",
	nature: "Nature de l’acte",
	material: "Matériaux",
	panier: "Panier",
	limitCents: "Honoraires limites",
	feeCents: "Honoraires",
	deviceCents: "Dont prix du dispositif médical",
	base: "Base de remboursement",
	amoCents: "Montant remboursé",
	restCents: "Montant non remboursé",
};

export const RULE_TITLES: Record<RuleId, string> = {
	D1: "Validité du devis",
	D2: "Informations de la ligne",
	D3a: "Limite indiquée sur le devis",
	D3b: "Liste officielle des honoraires limites",
	D4: "Calcul de la ligne",
	"D4-total": "Totaux",
	D5: "Alternatives",
	D6: "Fabrication",
	D7: "Matériaux",
	"D8-share": "Remboursement en 2027",
	"D8-limit": "Limite en 2027",
	D9: "Base de remboursement officielle",
};

export { STATUS_LABELS } from "../form/status.ts";

/** Questions to put to the dentist, ready to copy. */
const QUESTIONS: Record<RuleId, string> = {
	D1: "Ce devis est-il toujours valable ? Jusqu’à quelle date ?",
	D2: "Pouvez-vous compléter les informations manquantes de cette ligne ?",
	D3a: "Les honoraires de cette ligne dépassent la limite indiquée. Pouvez-vous le vérifier ?",
	D3b: "Pour ce code, le panier ou la limite semblent différer de la liste officielle. Pouvez-vous le vérifier ?",
	D4: "Ces montants ne concordent pas. Pouvez-vous les vérifier ?",
	"D4-total": "Ces montants ne concordent pas. Pouvez-vous les vérifier ?",
	D5: "Existe-t-il pour ce traitement une solution 100 % Santé ou à reste à charge modéré ?",
	D6: "Où le dispositif médical sera-t-il fabriqué, y compris en cas de sous-traitance ?",
	D7: "Quels matériaux seront utilisés ?",
	"D8-share": "Si les soins ont lieu en 2027, quel montant restera à ma charge ?",
	"D8-limit": "La limite de cet acte baisse en 2027. Quel montant sera facturé si les soins ont lieu en 2027 ?",
	D9: "La base de remboursement de cette ligne semble différer de la liste officielle. Pouvez-vous la vérifier ?",
};

/** A question that fits one finding better than the question of its rule. */
const FINDING_QUESTIONS: Partial<Record<Finding["kind"], string>> = {
	"no-printed-limit": "Le devis indique « Aucun » comme limite. Quelle limite s’applique à cet acte dans ce panier ?",
	"base-outside-nomenclature":
		"Cet acte est indiqué hors nomenclature, mais la ligne donne une base de remboursement. Pouvez-vous le vérifier ?",
};

const AGREEMENT: Record<RuleId, string> = {
	D1: "La date de validité n’est pas dépassée.",
	D2: "Les informations de la ligne sont saisies.",
	D3a: "Les honoraires ne dépassent pas la limite indiquée.",
	D3b: "Panier et limite conformes à la liste officielle.",
	D4: "Les montants de la ligne concordent.",
	"D4-total": "Les totaux correspondent à la somme des lignes.",
	D5: "Le devis propose une alternative.",
	D6: "Le lieu de fabrication et la sous-traitance sont indiqués.",
	D7: "Les matériaux sont indiqués.",
	"D8-share": "",
	"D8-limit": "",
	D9: "Base de remboursement conforme à la liste officielle.",
};

const NOTES: Record<NonNullable<QuoteCheck["note"]>, string> = {
	unlimited: "Panier 3, honoraires libres : ce code n’est pas dans la liste des honoraires limites.",
	"outside-nomenclature": "Acte hors nomenclature : pas de base de remboursement, comme indiqué.",
};

const REASONS: Record<NonNullable<QuoteCheck["reason"]>, string> = {
	"code-not-listed": "Code absent de la liste des honoraires limites : acte non comparé.",
	"before-table": "La liste utilisée commence en 2026 : devis antérieur non comparé.",
	"no-line": "Aucune ligne saisie : rien à comparer.",
	"base-not-listed": "Code absent de la liste des bases de remboursement : base non comparée.",
	conditional:
		"Pour ce code, la base dépend de conditions (inscription à la liste, avis de la HAS ou ALD) : base non comparée.",
	"not-reimbursed":
		"Acte indiqué non remboursable (NR), alors que ce code a une base dans la liste officielle : selon le patient ou l’indication, il peut ne pas être remboursé. Base non comparée.",
};

const TOTAL_PARTS: Record<TotalName, string> = {
	totalFeeCents: "des honoraires",
	totalBaseCents: "des bases de remboursement",
	totalAmoCents: "remboursé",
	totalRestCents: "non remboursé",
};

const euros = (cents: number) => formatCents(cents, "EUR");

const labels = (names: readonly (LineFieldName | DocumentFieldName)[]) =>
	names.map((name) => FIELD_LABELS[name]).join(", ");

function describeFinding(finding: Finding): string
{
	switch (finding.kind)
	{
		case "absent":
			return `Absent du devis : ${labels(finding.fields)}.`;
		case "above-printed-limit":
			return `Honoraires de ${euros(finding.feeCents)}, au-dessus de la limite indiquée de ${euros(finding.limitCents)}.`;
		case "no-printed-limit":
			return `Limite indiquée : « Aucun ». Le panier ${finding.panier} prévoit pourtant des honoraires limites.`;
		case "basket-differs":
			return `Panier ${finding.printed} sur le devis, panier ${finding.official} dans la liste officielle pour ce code.`;
		case "limit-differs":
			return `Limite indiquée : ${euros(finding.printedCents)}. Limite officielle : ${euros(finding.officialCents)}.`;
		case "above-official-limit":
			return `Honoraires de ${euros(finding.feeCents)}, au-dessus de la limite officielle de ${euros(finding.officialCents)}.`;
		case "paid-above-base":
			return `Montant remboursé de ${euros(finding.amoCents)}, supérieur à la base de ${euros(finding.baseCents)}.`;
		case "paid-without-base":
			return `Acte non remboursable (NR) avec un montant remboursé de ${euros(finding.amoCents)}.`;
		case "device-above-fee":
			return `Prix du dispositif de ${euros(finding.deviceCents)}, supérieur aux honoraires de ${euros(finding.feeCents)}.`;
		case "rest-differs":
			return `Honoraires moins montant remboursé : ${euros(finding.expectedCents)}. Montant non remboursé indiqué : ${euros(finding.foundCents)}.`;
		case "no-material":
			return "Aucun matériau indiqué sur le devis.";
		case "expired":
			return `La date de validité du devis (${formatIsoDate(finding.validUntil)}) est dépassée.`;
		case "no-validity":
			return "Le devis n’indique pas de date de validité.";
		case "total-differs":
			return `Total ${TOTAL_PARTS[finding.name]} indiqué : ${euros(finding.foundCents)}. Somme des lignes : ${euros(finding.expectedCents)}.`;
		case "no-alternative":
			return "Des actes en panier 2 ou 3, sans alternative proposée sur le devis.";
		case "no-manufacture-place":
			return "Le devis n’indique pas le lieu de fabrication.";
		case "no-subcontracting-answer":
			return "Le devis ne dit pas s’il y a une sous-traitance.";
		case "subcontracting-without-place":
			return "Sous-traitance indiquée sans lieu.";
		case "share-changes":
			return "Ce devis peut encore servir en 2027. Au 1er janvier 2027, la part que l’Assurance Maladie ne rembourse pas augmente pour des soins dentaires, avec des exceptions (100 % Santé notamment). Aucun montant n’est calculé ici.";
		case "base-differs":
			return `Base indiquée : ${euros(finding.printedCents)}. Base officielle pour ${finding.year} : ${euros(finding.officialCents)} (hors majoration outre-mer).`;
		case "base-outside-nomenclature":
			return `Acte hors nomenclature avec une base de remboursement de ${euros(finding.printedCents)}.`;
		case "limit-falls":
			return `La limite de cet acte passe de ${euros(finding.limitCents)} en 2026 à ${euros(finding.nextCents)} en 2027. Honoraires indiqués : ${euros(finding.feeCents)}.`;
	}
}

export function describeCheck(check: QuoteCheck): string
{
	const parts = check.findings.map(describeFinding);
	if (check.reason !== undefined)
	{
		parts.push(REASONS[check.reason]);
	}

	if (check.missing.length > 0)
	{
		const start = check.missing.length === 1 ? "Valeur manquante" : "Valeurs manquantes";
		parts.push(`${start} : ${labels(check.missing)}.`);
	}

	if (parts.length > 0)
	{
		return parts.join(" ");
	}

	return check.note === undefined ? AGREEMENT[check.ruleId] : NOTES[check.note];
}

export function questionFor(check: QuoteCheck): string | null
{
	if (check.status !== "needs-review")
	{
		return null;
	}

	const fitting = check.findings.map((finding) => FINDING_QUESTIONS[finding.kind]).find((each) => each !== undefined);

	return fitting ?? QUESTIONS[check.ruleId];
}

/** Heading of the results of one line, or of the whole quote. */
export function groupTitle(line: number | null, quote: DentalQuote): string
{
	if (line === null)
	{
		return "Devis";
	}

	const found = quote.lines.find((each) => each.number === line);
	const tooth = found?.tooth.status === "confirmed" ? [`dent ${found.tooth.value}`] : [];
	const panier = found?.panier.status === "confirmed" ? [`panier ${found.panier.value}`] : [];

	return [`Ligne ${line}`, ...tooth, ...panier].join(" · ");
}

/** Under the questions of a quote: another dentist, on the care list. The note says what the list is not. */
export const SECOND_OPINION = {
	title: "Un second avis\u00a0?",
	link: "Trouver un autre dentiste à Paris",
	note: "La carte des soins donne des adresses d’annuaires publics, sans classement ni recommandation.",
} as const;

/** Another dentist is offered when the quote raises a question for the one who wrote it, and not when it only agrees or lacks values. */
export function offersAnotherDentist(checks: readonly QuoteCheck[]): boolean
{
	return checks.some((check) => check.status === "needs-review");
}

/** Said once a PDF has filled the form. */
/** The progress of a picture, and which turn of a photo is being tried. */
export type QuoteProgress = PagesProgress & { attempt: number; attempts: number };

/** Null while a PDF is opened and its text read. */
export function openingStatus(progress: QuoteProgress | null): string
{
	if (progress === null)
	{
		return "Lecture du devis sur cet appareil…";
	}

	if (progress.attempt > 1)
	{
		return `Tableau non trouvé, nouvel essai avec l’image tournée (${progress.attempt} sur ${progress.attempts})…`;
	}

	if (progress.stage === "loading")
	{
		return "Chargement du moteur de lecture…";
	}

	const page = progress.pageCount > 1 ? `, page ${progress.page} sur ${progress.pageCount}` : "";

	return `Lecture de l’image sur cet appareil${page}…`;
}

/** Where the values were read: the text of a PDF, a photo, or the picture of a scanned PDF. */
export type ReadSource = "text" | "picture" | "scan";

export function readNotice(lineCount: number, pages: readonly number[], source: ReadSource): string
{
	const where = source === "picture" ? "" : ` (${pages.length === 1 ? "page" : "pages"} ${pages.join(", ")})`;
	if (lineCount === 0)
	{
		return `Aucune ligne d’acte lue dans le tableau${where}. Saisissez-les.`;
	}

	const acts = lineCount === 1 ? "1 ligne d’acte lue" : `${lineCount} lignes d’actes lues`;
	const then = "puis indiquez le lieu de fabrication, la sous-traitance et les alternatives.";
	if (source === "text")
	{
		return `${acts} dans le PDF${where}. Comparez chaque valeur avec le devis, ${then}`;
	}

	const read = source === "picture" ? "sur la photo" : `sur l’image du PDF${where}`;

	return `${acts} ${read}. Sur une image, des chiffres peuvent être mal lus : comparez chaque valeur avec le devis, ${then}`;
}
