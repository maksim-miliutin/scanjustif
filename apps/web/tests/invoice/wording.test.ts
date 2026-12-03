import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { checkInvoice, type InvoiceCheck, type InvoiceRuleId } from "../../src/domain/invoice/check.ts";
import { describeCheck, groupTitle, questionFor, uncheckedNotice } from "../../src/features/invoice/text.ts";
import { invoiceFrom, STAY, type InvoiceLineValues, type InvoiceValues } from "../support/invoice.ts";

function found(ruleId: InvoiceRuleId, document: InvoiceValues, ...lines: InvoiceLineValues[]): InvoiceCheck
{
	const check = checkInvoice(invoiceFrom(document, ...lines)).find((each) => each.ruleId === ruleId);
	assert.ok(check !== undefined, ruleId);

	return check;
}

const sentence = (ruleId: InvoiceRuleId, document: InvoiceValues, ...lines: InvoiceLineValues[]) =>
	describeCheck(found(ruleId, document, ...lines));

/** Invoices that together reach every finding. */
const TROUBLED: InvoiceCheck[] = [
	"Frais de dossier",
	"Prise de rendez-vous",
	"Annulation",
	"Envoi des résultats",
	"Remise du compte rendu",
	"Archivage",
	"Frais de tiers payant",
	"Télévision",
	"Lit accompagnant",
	"Forfait confort",
	// Last of its rule, so that the question of the room is the one the map keeps.
	"Chambre particulière",
].flatMap((label) => checkInvoice(invoiceFrom({}, { label, amountCents: "10" })))
	.filter((check) => check.line !== null)
	.concat(
		checkInvoice(invoiceFrom(
			{ ...STAY, totalCents: "1" },
			{ label: "Forfait journalier", amountCents: "80" },
			{ label: "FJ", amountCents: "115" },
			{ label: "PF 32", amountCents: "40" },
		)),
	);

describe("invoice wording", () =>
{
	it("names the fee and where the rule comes from", () =>
	{
		assert.equal(
			sentence("F1", {}, { label: "Frais de dossier" }),
			"Libellé proche de frais que la DGCCRF cite comme non facturables en plus des soins : frais de dossier ou frais administratifs.",
		);
	});

	it("says when a service can be charged", () =>
	{
		assert.equal(
			sentence("F2", {}, { label: "Chambre particulière" }),
			"Chambre particulière : facturable seulement si vous l’avez demandée et si votre état de santé ne l’imposait pas.",
		);
		assert.equal(
			sentence("F2", {}, { label: "Location TV" }),
			"Télévision, téléphone ou internet : facturable seulement si vous l’avez demandé.",
		);
	});

	it("gives the amounts of a daily fee above the stay", () =>
	{
		assert.equal(
			sentence("F3", STAY, { label: "Forfait journalier", amountCents: "115" }),
			"Forfait journalier de 115,00 €, pour un séjour de 4 jours : 92,00 € au plus, jour de sortie compris.",
		);
		assert.equal(
			sentence("F3", STAY, { label: "Forfait journalier", amountCents: "80" }),
			"Forfait journalier de 80,00 € : ce n’est pas un nombre entier de jours à 23,00 €.",
		);
		assert.equal(
			sentence("F3", STAY, { label: "Forfait journalier", amountCents: "92" }),
			"Montant compatible avec la durée du séjour et le tarif de chaque jour.",
		);
	});

	it("gives the cap of the flat participation", () =>
	{
		assert.equal(
			sentence("F4", STAY, { label: "PF 32", amountCents: "40" }),
			"Participation forfaitaire de 40,00 €, au-dessus du plafond de 32,00 €.",
		);
		assert.equal(sentence("F4", STAY, { label: "PF 32", amountCents: "32" }), "Montant dans la limite du plafond.");
	});

	it("names what is missing and why nothing was compared", () =>
	{
		assert.equal(
			sentence("F3", {}, { label: "FJ" }),
			"Valeurs manquantes : Montant, Date d’entrée ou des soins, Date de sortie, Service de psychiatrie.",
		);
		assert.equal(
			sentence("F4", { admission: "2018-06-01" }, { label: "PF 24", amountCents: "18" }),
			"Date antérieure aux montants connus de l’application : non comparé.",
		);
		assert.equal(sentence("F5", {}), "Aucune ligne saisie : rien à comparer.");
	});

	it("names a group by its line and its label", () =>
	{
		const invoice = invoiceFrom({}, { label: "", amountCents: "5" }, { label: "Télévision", amountCents: "18" });

		assert.equal(groupTitle(null, invoice), "Facture");
		assert.equal(groupTitle(2, invoice), "Ligne 2 · Télévision");
		assert.equal(groupTitle(1, invoice), "Ligne 1");
	});

	it("counts the lines that no rule read", () =>
	{
		assert.equal(uncheckedNotice(0), null);
		assert.equal(uncheckedNotice(1), "1 ligne n’est reconnue par aucun contrôle : elle n’a pas été comparée.");
		assert.equal(uncheckedNotice(3), "3 lignes ne sont reconnues par aucun contrôle : elles n’ont pas été comparées.");
	});

	it("never accuses anyone", () =>
	{
		const all = TROUBLED.map((check) => `${describeCheck(check)} ${questionFor(check) ?? ""}`);

		assert.ok(all.every((text) => text.trim() !== "" && !/undefined|NaN/.test(text)), "a text is incomplete");
		assert.deepEqual(all.filter((text) => /illégal|fraud|abus|interdit|infraction|violation/i.test(text)), []);
	});

	it("reaches every kind of finding in the test invoices", () =>
	{
		const kinds = new Set(TROUBLED.flatMap((check) => check.findings.map((finding) =>
			finding.kind === "extra-fee" ? finding.fee : finding.kind === "on-request" ? finding.service : finding.kind)));

		assert.equal(kinds.size, 7 + 4 + 4);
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
			F1: "À quoi correspond cette somme ? D’après la DGCCRF, ce type de frais ne peut pas être facturé en plus des soins.",
			F2: "Pouvez-vous me montrer ma demande écrite de chambre particulière ?",
			F3: "Le forfait journalier facturé compte plus de jours que mon séjour. Pouvez-vous le vérifier ?",
			F4: "Cette participation forfaitaire dépasse le plafond. Pouvez-vous la vérifier ?",
			F5: "Le total ne correspond pas à la somme des lignes. Pouvez-vous le vérifier ?",
		});
		assert.equal(
			questionFor(found("F2", {}, { label: "Télévision" })),
			"Pouvez-vous me montrer ma demande écrite pour cette prestation ?",
		);
		assert.equal(
			questionFor(found("F3", STAY, { label: "FJ", amountCents: "80" })),
			"Combien de jours de forfait journalier sont facturés, et à quel tarif ?",
		);
	});
});
