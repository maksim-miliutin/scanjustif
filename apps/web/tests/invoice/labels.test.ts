import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { kindOfLabel } from "../../src/domain/invoice/labels.ts";

const kinds = (...labels: string[]) => labels.map((label) => kindOfLabel(label));

describe("the kind of an invoice line", () =>
{
	it("knows the daily fee, however it is written", () =>
	{
		assert.deepEqual(
			kinds("Forfait journalier (4 jours)", "FORFAIT HOSPITALIER", "FJ", "Forfait journalier hospitalier"),
			Array(4).fill({ kind: "daily-fee" }),
		);
	});

	it("knows the flat participation on costly acts", () =>
	{
		assert.deepEqual(
			kinds("Participation forfaitaire 32 €", "PF 24", "Forfait actes lourds", "Part. forfaitaire"),
			Array(4).fill({ kind: "flat-participation" }),
		);
	});

	it("names each fee the DGCCRF lists as not to be charged", () =>
	{
		const fees = (...labels: string[]) => kinds(...labels).map((each) => (each.kind === "extra-fee" ? each.fee : each.kind));

		assert.deepEqual(fees("Frais de dossier", "Ouverture de dossier", "Frais administratifs", "Frais de gestion"), [
			"file",
			"file",
			"file",
			"file",
		]);
		assert.deepEqual(fees("Prise de rendez-vous en ligne", "Frais de RDV"), ["appointment", "appointment"]);
		assert.deepEqual(fees("Annulation tardive", "Rendez-vous non honoré", "RDV manqué"), [
			"cancellation",
			"cancellation",
			"cancellation",
		]);
		assert.deepEqual(fees("Envoi des résultats", "Frais postaux"), ["sending", "sending"]);
		assert.deepEqual(fees("Remise du compte-rendu", "Copie des résultats"), ["report", "report"]);
		assert.deepEqual(fees("Archivage", "Conservation du dossier"), ["archive", "archive"]);
		assert.deepEqual(fees("Frais de tiers payant", "Supplément tiers payant"), ["third-party", "third-party"]);
	});

	it("names what is charged only on request", () =>
	{
		const services = (...labels: string[]) =>
			kinds(...labels).map((each) => (each.kind === "on-request" ? each.service : each.kind));

		assert.deepEqual(services("Chambre particulière", "CHAMBRE INDIVIDUELLE", "Ch. particulière", "Supplément chambre"), [
			"room",
			"room",
			"room",
			"room",
		]);
		assert.deepEqual(services("Télévision", "Location TV", "Wi-Fi", "Téléphone"), ["media", "media", "media", "media"]);
		assert.deepEqual(services("Lit accompagnant", "Repas accompagnant"), ["companion", "companion"]);
		assert.deepEqual(services("Forfait ambulatoire", "Forfait confort", "Prestation hôtelière"), [
			"comfort",
			"comfort",
			"comfort",
		]);
	});

	it("leaves the cost of care and look-alike words alone", () =>
	{
		assert.deepEqual(
			kinds(
				"Frais de séjour",
				"Honoraires chirurgien",
				"Ticket modérateur",
				"Dépassement d’honoraires",
				"Dossier n° 1234",
				"Télé-expertise",
				"Téléconsultation",
				"Accompagnement psychologique",
				"",
			),
			Array(9).fill({ kind: "other" }),
		);
	});
});
