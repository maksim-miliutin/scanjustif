import assert from "node:assert/strict";
import { describe, it } from "node:test";

import type { SpecialistPoint } from "../../src/domain/care/points.ts";
import type { CheckStatus } from "../../src/domain/documents/types.ts";
import {
	districtName,
	KIND_CHOICES,
	offersSecondOpinion,
	pointTitle,
	resultsLine,
	SECOND_OPINION,
	sourcesLine,
} from "../../src/features/care/text.ts";
import { CARE_FILE } from "../support/care.ts";

const point = (index: number) => CARE_FILE.points[index]!;

function specialists(kind: SpecialistPoint["kind"], count: number): SpecialistPoint
{
	return { kind, count, address: "1 Rue Fictive 75001 Paris", district: 1, lat: 48.86, lon: 2.34 };
}

describe("care wording", () =>
{
	it("offers the professions first, then the sites, as the file orders them", () =>
	{
		assert.deepEqual(KIND_CHOICES.map((choice) => choice.kind), ["dentist", "optician", "audiologist", "hospital", "clinic", "health-centre"]);
		assert.deepEqual(KIND_CHOICES.map((choice) => choice.label), [
			"Chirurgiens-dentistes",
			"Opticiens-lunetiers",
			"Audioprothésistes",
			"Hôpitaux",
			"Cliniques",
			"Centres de santé",
		]);
	});

	it("counts the practitioners of an address, in the singular or the plural", () =>
	{
		assert.equal(pointTitle(specialists("dentist", 3)), "3 chirurgiens-dentistes");
		assert.equal(pointTitle(specialists("dentist", 1)), "1 chirurgien-dentiste");
		assert.equal(pointTitle(specialists("optician", 1)), "1 opticien-lunetier");
		assert.equal(pointTitle(specialists("optician", 4)), "4 opticiens-lunetiers");
		assert.equal(pointTitle(specialists("audiologist", 2)), "2 audioprothésistes");
		assert.equal(pointTitle(specialists("audiologist", 1)), "1 audioprothésiste");
	});

	it("names a site by its own name", () =>
	{
		assert.equal(pointTitle(point(0)), "HOPITAL FICTIF");
		assert.equal(pointTitle(point(CARE_FILE.points.findIndex((each) => each.kind === "clinic"))), "CLINIQUE FICTIVE");
		assert.equal(pointTitle(point(CARE_FILE.points.findIndex((each) => each.kind === "health-centre"))), "CENTRE DE SANTE FICTIF");
	});

	it("names the districts of Paris", () =>
	{
		assert.equal(districtName(1), "1er arrondissement");
		assert.equal(districtName(2), "2e arrondissement");
		assert.equal(districtName(11), "11e arrondissement");
		assert.equal(districtName(20), "20e arrondissement");
	});

	it("counts the addresses found, with a space between the thousands", () =>
	{
		assert.equal(resultsLine(0), "Aucune adresse.");
		assert.equal(resultsLine(1), "1 adresse.");
		assert.equal(resultsLine(7), "7 adresses.");
		assert.equal(resultsLine(1000), "1\u00A0000 adresses.");
		assert.equal(resultsLine(2513), "2\u00A0513 adresses.");
		assert.equal(resultsLine(1234567), "1\u00A0234\u00A0567 adresses.");
	});

	it("says from when the data are, in the order of the French dates", () =>
	{
		assert.equal(
			sourcesLine({ finess: "2026-12", rpps: "2026-12-05" }),
			"Données : professionnels au 05/12/2026 (RPPS), établissements au 12/2026 (FINESS).",
		);
	});
});

describe("the offer of a second opinion", () =>
{
	const statuses = (...each: CheckStatus[]) => each.map((status) => ({ status }));

	it("is made when a check asks something, and only then", () =>
	{
		assert.equal(offersSecondOpinion(statuses("consistent", "needs-review", "incomplete")), true);
		assert.equal(offersSecondOpinion(statuses("needs-review")), true);
		assert.equal(offersSecondOpinion(statuses("consistent", "incomplete", "read-only")), false);
		assert.equal(offersSecondOpinion([]), false);
	});

	it("names the care list in French, for each of the three professions, with no long dash, and promises no ranking", () =>
	{
		assert.equal(SECOND_OPINION.title, "Un second avis\u00a0?");
		assert.deepEqual(SECOND_OPINION.links, {
			dentist: "Trouver un autre dentiste à Paris",
			optician: "Trouver un autre opticien à Paris",
			audiologist: "Trouver un autre audioprothésiste à Paris",
		});
		assert.match(SECOND_OPINION.note, /sans classement ni recommandation/);
		const said = [SECOND_OPINION.title, ...Object.values(SECOND_OPINION.links), SECOND_OPINION.note].join(" ");
		assert.ok(!/[—–]/.test(said));
		assert.ok(!/'/.test(said), "a straight apostrophe");
	});

	it("only offers the professions that the list can be filtered on", () =>
	{
		const kinds = KIND_CHOICES.map((choice) => choice.kind) as string[];
		for (const kind of Object.keys(SECOND_OPINION.links))
		{
			assert.ok(kinds.includes(kind), kind);
		}
	});
});
