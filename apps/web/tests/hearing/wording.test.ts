import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { checkHearingQuote, type HearingCheck, type HearingRuleId } from "../../src/domain/hearing/check.ts";
import type { OfferItem } from "../../src/domain/hearing/types.ts";
import { checkContext, checkTitle, describeCheck, questionFor } from "../../src/features/hearing/text.ts";
import { DATES, hearingFrom, TODAY, type HearingValues } from "../support/hearing.ts";

type Extra = Parameters<typeof hearingFrom>[1];

function found(ruleId: HearingRuleId, item: OfferItem | null, document: HearingValues, extra?: Extra, today = TODAY): HearingCheck
{
	const check = checkHearingQuote(hearingFrom(document, extra), today).find((each) => each.ruleId === ruleId && each.item === item);
	assert.ok(check !== undefined, `${ruleId} ${item ?? ""}`);

	return check;
}

const sentence = (...args: Parameters<typeof found>) => describeCheck(found(...args));

const ADULT: HearingValues = { ...DATES, group: "adult" };

/** Quotes that together reach every finding. */
const TROUBLED: HearingCheck[] = [
	...checkHearingQuote(hearingFrom({ issued: "2026-11-20", validUntil: "2026-12-01", prescribed: "2026-11-21" }), TODAY),
	...checkHearingQuote(hearingFrom({ issued: "2026-11-20" }, { absent: ["validUntil", "prescribed", "offer"] }), TODAY),
	...checkHearingQuote(hearingFrom(
		{ ...DATES, totalCents: "1", amoCents: "0", amcCents: "0", remainingCents: "2" },
		{ right: { fitting: "renewal", previous: "2024-01-10", priceCents: "1 500" } },
	), TODAY),
	...checkHearingQuote(hearingFrom(ADULT, { left: { fitting: "first", priceCents: "990" } }), TODAY),
];

describe("hearing aid wording", () =>
{
	it("says how long the quote must stay valid, and when the prescription is", () =>
	{
		assert.equal(
			sentence("A1", null, { ...DATES, validUntil: "2026-12-31" }),
			"Validité de moins de deux mois : le devis devrait rester valable au moins jusqu’au 20/01/2027.",
		);
		assert.equal(sentence("A2", null, { ...DATES, prescribed: "2026-11-21" }), "Prescription datée du 21/11/2026, après le devis.");
		assert.equal(sentence("A2", null, DATES), "Prescription datée au plus tard le jour du devis.");
	});

	it("gives the price and the limit it is compared with", () =>
	{
		assert.equal(
			sentence("A4", "left", ADULT, { left: { fitting: "first", priceCents: "990" } }),
			"Prix : 990,00\u00a0€. Prix limite par oreille à partir de 20 ans : 950,00\u00a0€.",
		);
		assert.equal(
			sentence("A4", "right", { ...DATES, group: "young" }, { right: { fitting: "first", priceCents: "1 500" } }),
			"Prix : 1\u202f500,00\u00a0€. Prix limite par oreille avant 20 ans ou en cas de cécité : 1\u202f400,00\u00a0€.",
		);
		assert.equal(
			sentence("A4", "right", DATES, { right: { fitting: "first", priceCents: "1 500" } }),
			"Prix : 1\u202f500,00\u00a0€. Le plus haut prix limite d’une aide 100\u00a0% santé est 1\u202f400,00\u00a0€.",
		);
	});

	it("asks for the age when the price could be right or not", () =>
	{
		assert.equal(
			sentence("A4", "right", DATES, { right: { fitting: "first", priceCents: "1 000" } }),
			"Prix entre les prix limites de 950\u00a0€ et de 1\u202f400\u00a0€. Pour comparer, saisissez : Âge du patient.",
		);
	});

	it("says from when a renewal is paid for", () =>
	{
		assert.equal(
			sentence("A5", "right", ADULT, { right: { fitting: "renewal", previous: "2024-01-10", priceCents: "950" } }),
			"Précédent appareil le 10/01/2024 : un renouvellement est pris en charge à partir du 10/01/2028.",
		);
		assert.equal(sentence("A5", "right", ADULT, { right: { fitting: "first", priceCents: "950" } }), "Pas de délai à attendre.");
		assert.equal(sentence("A5", "right", ADULT, { right: { fitting: "renewal" } }), "Valeur manquante : Précédent appareillage.");
	});

	it("titles a check by its rule, and tells the ear in the list of questions", () =>
	{
		const check = found("A4", "left", ADULT, { left: { fitting: "first", priceCents: "990" } });
		assert.equal(checkTitle(check), "Prix limite");
		assert.equal(checkContext(check), "Oreille gauche, prix limite");
		assert.equal(checkContext(found("A7", null, DATES)), "Reste à charge");
	});

	it("never accuses anyone", () =>
	{
		const all = TROUBLED.map((check) => `${describeCheck(check)} ${questionFor(check) ?? ""}`);

		assert.ok(all.every((text) => text.trim() !== "" && !/undefined|NaN|null/.test(text)), "a text is incomplete");
		assert.deepEqual(all.filter((text) => /illégal|fraud|abus|interdit|infraction|violation/i.test(text)), []);
	});

	it("reaches every kind of finding in the test quotes", () =>
	{
		const kinds = new Set(TROUBLED.flatMap((check) => check.findings.map((finding) => finding.kind)));

		assert.equal(kinds.size, 11);
	});

	it("offers a question only where there is something to ask", () =>
	{
		for (const check of TROUBLED)
		{
			assert.equal(questionFor(check) !== null, check.status === "needs-review", check.ruleId);
		}

		assert.equal(questionFor(found("A1", null, DATES, {}, "2027-01-21")), "Ce devis est-il toujours valable ? Jusqu’à quelle date ?");
		assert.equal(
			questionFor(found("A2", null, { issued: "2026-11-20" }, { absent: ["prescribed"] })),
			"Le devis n’indique pas la date de la prescription médicale. Pouvez-vous l’ajouter ?",
		);
		assert.equal(
			questionFor(found("A3", null, DATES, { absent: ["offer"] })),
			"Pouvez-vous me proposer une aide auditive 100\u00a0% santé, comme le prévoit le devis normalisé ?",
		);
		assert.equal(
			questionFor(found("A5", "right", ADULT, { right: { fitting: "renewal", previous: "2024-01-10", priceCents: "950" } })),
			"Mon précédent appareil pour cette oreille a moins de quatre ans. Le nouveau sera-t-il remboursé ?",
		);
	});
});
