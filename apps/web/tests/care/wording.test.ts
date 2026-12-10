import assert from "node:assert/strict";
import { describe, it } from "node:test";

import type { SpecialistPoint } from "../../src/domain/care/points.ts";
import type { CheckStatus } from "../../src/domain/documents/types.ts";
import {
	allPlacesLabel,
	KIND_CHOICES,
	offersSecondOpinion,
	placeGroups,
	pointTitle,
	resultsLine,
	SECOND_OPINION,
	sourcesLine,
} from "../../src/features/care/text.ts";
import { CARE_FILE } from "../support/care.ts";

const point = (index: number) => CARE_FILE.points[index]!;

function specialists(kind: SpecialistPoint["kind"], count: number): SpecialistPoint
{
	return { kind, count, address: "1 Rue Fictive 75001 Paris", place: "75101", lat: 48.86, lon: 2.34 };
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

	it("lists the districts of Paris in their order, without a group", () =>
	{
		assert.deepEqual(placeGroups(CARE_FILE.places, "paris"), [{
			label: null,
			places: [
				{ code: "75101", name: "1er arrondissement" },
				{ code: "75111", name: "11e arrondissement" },
				{ code: "75120", name: "20e arrondissement" },
			],
		}]);
		assert.equal(allPlacesLabel("paris"), "Tous les arrondissements");
	});

	it("lists the places of a wider zone by department, the communes by name", () =>
	{
		const places = {
			...CARE_FILE.places,
			"92002": { name: "Antony", department: "92", grandParis: true },
			"95018": { name: "Argenteuil", department: "95", grandParis: true },
		};
		assert.deepEqual(placeGroups(places, "grand-paris").map((group) => [group.label, group.places.map((place) => place.name)]), [
			["Paris (75)", ["1er arrondissement", "11e arrondissement", "20e arrondissement"]],
			["Hauts-de-Seine (92)", ["Antony", "Boulogne-Billancourt"]],
			["Val-d’Oise (95)", ["Argenteuil"]],
		]);
		assert.deepEqual(placeGroups(places, "ile-de-france").map((group) => group.label), ["Paris (75)", "Yvelines (78)", "Hauts-de-Seine (92)", "Val-d’Oise (95)"]);
		assert.equal(allPlacesLabel("grand-paris"), "Toutes les communes");
		assert.equal(allPlacesLabel("ile-de-france"), "Toutes les communes");
	});

	it("sorts the names of communes as a French reader does", () =>
	{
		const places = {
			"77001": { name: "Égreville", department: "77", grandParis: false },
			"77002": { name: "Ecuelles", department: "77", grandParis: false },
			"77003": { name: "Esbly", department: "77", grandParis: false },
		};
		assert.deepEqual(placeGroups(places, "ile-de-france")[0]?.places.map((place) => place.name), ["Ecuelles", "Égreville", "Esbly"]);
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
