import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { checkQuote, type QuoteCheck, type RuleId } from "../../src/domain/dental/check.ts";
import { describeCheck, groupTitle, offersAnotherDentist, openingStatus, questionFor, readNotice, SECOND_OPINION, STATUS_LABELS } from "../../src/features/dental/text.ts";
import { ABSENT, GOOD_LINE, quoteFrom, type DocumentValues, type LineValues } from "../support/quote.ts";

const TODAY = "2026-11-30";

function checks(document: DocumentValues, ...lines: LineValues[]): QuoteCheck[]
{
	return checkQuote(quoteFrom({ quoteDate: "2026-11-20", ...document }, ...lines), TODAY);
}

function sentence(ruleId: RuleId, document: DocumentValues, line: LineValues): string
{
	const found = checks(document, line).find((each) => each.ruleId === ruleId);
	assert.ok(found !== undefined, ruleId);

	return describeCheck(found);
}

/** Quotes that together reach every finding. */
const TROUBLED: QuoteCheck[] = [
	// First, so that the question of D9 below is the one the map keeps.
	...checks({}, { ...GOOD_LINE, code: "HN", panier: "3", limitCents: "Aucun", base: "30" }),
	// First, so that the questions of D3a below are the ones the map keeps.
	...checks({}, { ...GOOD_LINE, limitCents: "Aucun" }),
	...checks(
		{
			validUntil: "2026-11-29",
			madeIn: ABSENT,
			subcontracting: "unplaced",
			alternatives: "no",
			totalFeeCents: "1",
			totalBaseCents: "1",
			totalAmoCents: "1",
			totalRestCents: "1",
		},
		{ ...GOOD_LINE, panier: "1", limitCents: "600", feeCents: "700", deviceCents: "800", amoCents: "130", material: ABSENT },
		{ ...GOOD_LINE, base: "NR", panier: ABSENT },
	),
	...checks({ validUntil: ABSENT, subcontracting: ABSENT, alternatives: "no" }, GOOD_LINE),
	...checks(
		{ validUntil: "2027-02-01" },
		{ ...GOOD_LINE, code: "HBLD090", panier: "1", limitCents: "150", feeCents: "150" },
		{ ...GOOD_LINE, base: "125" },
	),
];

describe("result wording", () =>
{
	it("states both amounts of a fee above the printed limit", () =>
	{
		assert.equal(
			sentence("D3a", {}, { ...GOOD_LINE, feeCents: "1600" }),
			"Honoraires de 1 600,00 €, au-dessus de la limite indiquée de 566,50 €.",
		);
	});

	it("says how the rest was calculated", () =>
	{
		assert.equal(
			sentence("D4", {}, { ...GOOD_LINE, restCents: "477,99" }),
			"Honoraires moins montant remboursé : 478,00 €. Montant non remboursé indiqué : 477,99 €.",
		);
	});

	it("gives both limits of a limit that falls", () =>
	{
		assert.equal(
			sentence(
				"D8-limit",
				{ validUntil: "2027-02-01" },
				{ ...GOOD_LINE, code: "HBLD090", panier: "1", limitCents: "150", feeCents: "150" },
			),
			"La limite de cet acte passe de 150,00 € en 2026 à 140,00 € en 2027. Honoraires indiqués : 150,00 €.",
		);
	});

	it("names the values that are missing", () =>
	{
		assert.equal(sentence("D2", {}, { ...GOOD_LINE, restCents: "" }), "Valeur manquante : Montant non remboursé.");
	});

	it("keeps what is missing next to what is asked", () =>
	{
		assert.equal(
			sentence("D2", {}, { ...GOOD_LINE, limitCents: ABSENT, restCents: "" }),
			"Absent du devis : Honoraires limites. Valeur manquante : Montant non remboursé.",
		);
	});

	it("claims only the basket and the limit when they match the official list", () =>
	{
		assert.equal(
			sentence("D3b", {}, { ...GOOD_LINE, feeCents: "600" }),
			"Panier et limite conformes à la liste officielle.",
		);
	});

	it("says why a basket 3 act outside the list agrees", () =>
	{
		assert.equal(
			sentence("D3b", {}, { ...GOOD_LINE, code: "HN", panier: "3", limitCents: "Aucun" }),
			"Panier 3, honoraires libres : ce code n’est pas dans la liste des honoraires limites.",
		);
	});

	it("asks for the limit when the quote prints Aucun in a basket that has one", () =>
	{
		const found = checks({}, { ...GOOD_LINE, limitCents: "Aucun" }).find((each) => each.ruleId === "D3a");
		assert.ok(found !== undefined);

		assert.equal(describeCheck(found), "Limite indiquée : « Aucun ». Le panier 2 prévoit pourtant des honoraires limites.");
		assert.equal(
			questionFor(found),
			"Le devis indique « Aucun » comme limite. Quelle limite s’applique à cet acte dans ce panier ?",
		);
	});

	it("says why nothing was compared", () =>
	{
		assert.equal(
			sentence("D3b", {}, { ...GOOD_LINE, code: "HBJD001" }),
			"Code absent de la liste des honoraires limites : acte non comparé.",
		);
	});

	it("gives the printed and the official base", () =>
	{
		assert.equal(
			sentence("D9", {}, { ...GOOD_LINE, base: "125" }),
			"Base indiquée : 125,00 €. Base officielle pour 2026 : 120,00 € (hors majoration outre-mer).",
		);
		assert.equal(sentence("D9", {}, GOOD_LINE), "Base de remboursement conforme à la liste officielle.");
	});

	it("says why a base was not compared", () =>
	{
		assert.equal(
			sentence("D9", {}, { ...GOOD_LINE, base: "NR" }),
			"Acte indiqué non remboursable (NR), alors que ce code a une base dans la liste officielle : selon le patient ou l’indication, il peut ne pas être remboursé. Base non comparée.",
		);
		assert.equal(
			sentence("D9", {}, { ...GOOD_LINE, code: "HBLD099" }),
			"Pour ce code, la base dépend de conditions (inscription à la liste, avis de la HAS ou ALD) : base non comparée.",
		);
		assert.equal(
			sentence("D9", {}, { ...GOOD_LINE, code: "HBJD999" }),
			"Code absent de la liste des bases de remboursement : base non comparée.",
		);
	});

	it("speaks of an act outside the nomenclature", () =>
	{
		const outside = { ...GOOD_LINE, code: "HN", panier: "3", limitCents: "Aucun" };
		const found = checks({}, { ...outside, base: "30" }).find((each) => each.ruleId === "D9");
		assert.ok(found !== undefined);

		assert.equal(sentence("D9", {}, { ...outside, base: "NR" }), "Acte hors nomenclature : pas de base de remboursement, comme indiqué.");
		assert.equal(describeCheck(found), "Acte hors nomenclature avec une base de remboursement de 30,00 €.");
		assert.equal(
			questionFor(found),
			"Cet acte est indiqué hors nomenclature, mais la ligne donne une base de remboursement. Pouvez-vous le vérifier ?",
		);
	});

	it("never accuses anyone", () =>
	{
		const all = TROUBLED.map((check) => `${describeCheck(check)} ${questionFor(check) ?? ""}`);

		assert.ok(all.every((text) => text.trim() !== "" && !/undefined|NaN/.test(text)), "a text is incomplete");
		assert.deepEqual(all.filter((text) => /illégal|fraud|abus|interdit|infraction|violation/i.test(text)), []);
	});

	it("reaches every kind of finding in the test quotes", () =>
	{
		const kinds = new Set(TROUBLED.flatMap((check) => check.findings.map((finding) => finding.kind)));

		assert.equal(kinds.size, 22);
	});

	it("offers a question only where there is something to ask", () =>
	{
		for (const check of TROUBLED)
		{
			assert.equal(questionFor(check) !== null, check.status === "needs-review", check.ruleId);
		}
	});

	it("uses the agreed questions", () =>
	{
		const questions = new Map(TROUBLED.flatMap((check) =>
		{
			const question = questionFor(check);

			return question === null ? [] : [[check.ruleId, question] as const];
		}));

		assert.deepEqual(Object.fromEntries(questions), {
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
			"D8-limit":
				"La limite de cet acte baisse en 2027. Quel montant sera facturé si les soins ont lieu en 2027 ?",
			D9: "La base de remboursement de cette ligne semble différer de la liste officielle. Pouvez-vous la vérifier ?",
		});
	});

	it("says how many acts a PDF gave, and on which pages", () =>
	{
		assert.equal(
			readNotice(3, [2], "text"),
			"3 lignes d’actes lues dans le PDF (page 2). Comparez chaque valeur avec le devis, puis indiquez le lieu de fabrication, la sous-traitance et les alternatives.",
		);
		assert.match(readNotice(1, [2, 3], "text"), /^1 ligne d’acte lue dans le PDF \(pages 2, 3\)\./);
		assert.equal(readNotice(0, [2], "text"), "Aucune ligne d’acte lue dans le tableau (page 2). Saisissez-les.");
	});

	it("warns that a picture is read with mistakes", () =>
	{
		assert.equal(
			readNotice(3, [1], "picture"),
			"3 lignes d’actes lues sur la photo. Sur une image, des chiffres peuvent être mal lus : comparez chaque valeur avec le devis, puis indiquez le lieu de fabrication, la sous-traitance et les alternatives.",
		);
		assert.match(readNotice(1, [2], "scan"), /^1 ligne d’acte lue sur l’image du PDF \(page 2\)\. Sur une image,/);
		assert.equal(readNotice(0, [1], "picture"), "Aucune ligne d’acte lue dans le tableau. Saisissez-les.");
	});

	it("says what is being read, which page of a scan, and which try of a photo", () =>
	{
		const once = { page: 1, pageCount: 1, attempt: 1, attempts: 1 };
		assert.equal(openingStatus(null), "Lecture du devis sur cet appareil…");
		assert.equal(openingStatus({ ...once, stage: "loading", fraction: 0.5 }), "Chargement du moteur de lecture…");
		assert.equal(openingStatus({ ...once, stage: "reading", fraction: 0.5 }), "Lecture de l’image sur cet appareil…");
		assert.equal(
			openingStatus({ ...once, stage: "reading", fraction: 0.5, page: 2, pageCount: 3 }),
			"Lecture de l’image sur cet appareil, page 2 sur 3…",
		);
		assert.equal(
			openingStatus({ ...once, stage: "reading", fraction: 0.5, attempt: 2, attempts: 3 }),
			"Tableau non trouvé, nouvel essai avec l’image tournée (2 sur 3)…",
		);
	});

	it("names a group by its line, tooth and basket", () =>
	{
		const quote = quoteFrom({}, { tooth: "26", panier: "2" }, { code: "HBJD001" });

		assert.equal(groupTitle(null, quote), "Devis");
		assert.equal(groupTitle(1, quote), "Ligne 1 · dent 26 · panier 2");
		assert.equal(groupTitle(2, quote), "Ligne 2");
		assert.equal(STATUS_LABELS.incomplete, "Non vérifié");
	});
});

describe("the offer of another dentist", () =>
{
	it("is made when the quote raises a question, and only then", () =>
	{
		assert.ok(TROUBLED.some((check) => check.status === "needs-review"));
		assert.ok(TROUBLED.some((check) => check.status === "incomplete"));
		assert.equal(offersAnotherDentist(TROUBLED), true);
		assert.equal(offersAnotherDentist(TROUBLED.filter((check) => check.status === "needs-review").slice(0, 1)), true);
		assert.equal(offersAnotherDentist(TROUBLED.filter((check) => check.status !== "needs-review")), false);
		assert.equal(offersAnotherDentist([]), false);
	});

	it("names the care list in French, with no long dash, and promises no ranking", () =>
	{
		assert.equal(SECOND_OPINION.title, "Un second avis\u00a0?");
		assert.equal(SECOND_OPINION.link, "Trouver un autre dentiste à Paris");
		assert.match(SECOND_OPINION.note, /sans classement ni recommandation/);
		assert.ok(!/[—–]/.test(Object.values(SECOND_OPINION).join(" ")));
		assert.ok(!/'/.test(Object.values(SECOND_OPINION).join(" ")), "a straight apostrophe");
	});
});
