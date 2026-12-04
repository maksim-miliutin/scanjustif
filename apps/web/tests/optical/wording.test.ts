import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { checkOpticalQuote, type OpticalCheck, type OpticalRuleId } from "../../src/domain/optical/check.ts";
import type { OfferItem } from "../../src/domain/optical/types.ts";
import { checkTitle, describeCheck, questionFor } from "../../src/features/optical/text.ts";
import { DATES, opticalFrom, TODAY, type OpticalValues } from "../support/optical.ts";

type Extra = Parameters<typeof opticalFrom>[1];

function found(ruleId: OpticalRuleId, item: OfferItem | null, document: OpticalValues, extra?: Extra, today = TODAY): OpticalCheck
{
	const check = checkOpticalQuote(opticalFrom(document, extra), today).find((each) => each.ruleId === ruleId && each.item === item);
	assert.ok(check !== undefined, `${ruleId} ${item ?? ""}`);

	return check;
}

const sentence = (...args: Parameters<typeof found>) => describeCheck(found(...args));

/** Quotes that together reach every finding. */
const TROUBLED: OpticalCheck[] = [
	...checkOpticalQuote(opticalFrom({ issued: "2026-11-20", validUntil: "2026-12-01" }), TODAY),
	...checkOpticalQuote(opticalFrom({ issued: "2026-11-20" }, { absent: ["validUntil", "offer"] }), TODAY),
	...checkOpticalQuote(opticalFrom(
		{ ...DATES, frameCents: "45", adaptationCents: "12", pairingCents: "20", subtotalCents: "1", amoCents: "0", amcCents: "0", remainingCents: "2" },
		{ right: { design: "unifocal", sphere: "-1", cylinder: "0", priceCents: "40" }, left: { design: "progressive", priceCents: "200" } },
	), TODAY),
];

describe("optical wording", () =>
{
	it("says how long the quote must stay valid", () =>
	{
		assert.equal(
			sentence("O1", null, { issued: "2026-11-20", validUntil: "2026-12-31" }),
			"Validité de moins de deux mois : le devis devrait rester valable au moins jusqu’au 20/01/2027.",
		);
		assert.equal(sentence("O1", null, DATES, {}, "2027-01-21"), "Date de validité dépassée : 20/01/2027.");
		assert.equal(sentence("O1", null, DATES), "Valable au moins deux mois, date non dépassée.");
	});

	it("gives the price and the limit it is compared with", () =>
	{
		assert.equal(sentence("O3", "frame", { ...DATES, frameCents: "45" }), "Prix : 45,00 €. Prix limite d’une monture 100\u00a0% santé : 30,00 €.");
		assert.equal(
			sentence("O3", "left", DATES, { left: { design: "progressive", sphere: "-3", cylinder: "-0,5", priceCents: "105" } }),
			"Prix : 105,00 €. Prix limite de ce verre pour cette correction : 95,00 €.",
		);
		assert.equal(
			sentence("O3", "right", DATES, { right: { design: "progressive", priceCents: "200" } }),
			"Prix : 200,00 €. Le plus haut prix limite d’un verre progressif est 170,00 €.",
		);
	});

	it("asks for the correction when the price could be right or not", () =>
	{
		assert.equal(
			sentence("O3", "right", DATES, { right: { design: "unifocal", priceCents: "40" } }),
			"Prix entre les prix limites possibles de ce type de verre. Pour comparer, saisissez : Sphère, Cylindre.",
		);
		assert.equal(sentence("O3", "right", DATES, { right: { priceCents: "40" } }), "Valeur manquante : Type de verre.");
	});

	it("titles a price limit by its line", () =>
	{
		assert.equal(checkTitle(found("O3", "left", DATES, { left: { design: "unifocal", priceCents: "10" } })), "Verre gauche");
		assert.equal(checkTitle(found("O5", null, DATES)), "Reste à charge");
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

		assert.equal(kinds.size, 8);
	});

	it("offers a question only where there is something to ask, and the agreed ones", () =>
	{
		for (const check of TROUBLED)
		{
			assert.equal(questionFor(check) !== null, check.status === "needs-review", check.ruleId);
		}

		assert.equal(questionFor(found("O1", null, DATES, {}, "2027-01-21")), "Ce devis est-il toujours valable ? Jusqu’à quelle date ?");
		assert.equal(
			questionFor(found("O2", null, DATES, { absent: ["offer"] })),
			"Pouvez-vous me proposer un équipement 100\u00a0% santé, comme le prévoit le devis normalisé ?",
		);
		assert.equal(
			questionFor(found("O3", "frame", { ...DATES, frameCents: "45" })),
			"Dans l’offre 100\u00a0% santé, ce prix dépasse le prix limite. Pouvez-vous le vérifier ?",
		);
	});
});
