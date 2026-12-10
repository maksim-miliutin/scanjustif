import type { CareFile } from "../../src/domain/care/file.ts";
import type { CarePoint } from "../../src/domain/care/points.ts";

// A fictitious care points file, as the publication writes it. Every address and every
// name of a site is invented; the places are real districts and communes.
export const CARE_FILE: CareFile = {
	sources: { finess: "2026-12", rpps: "2026-12-05" },
	places: {
		"75101": { name: "1er arrondissement", department: "75", grandParis: true },
		"75111": { name: "11e arrondissement", department: "75", grandParis: true },
		"75120": { name: "20e arrondissement", department: "75", grandParis: true },
		"78646": { name: "Versailles", department: "78", grandParis: false },
		"92012": { name: "Boulogne-Billancourt", department: "92", grandParis: true },
	},
	points: [
		{ kind: "hospital", name: "HOPITAL FICTIF", category: "Centre hospitalier", address: "1 Rue Fictive 75001 Paris", place: "75101", lat: 48.8606, lon: 2.3376 },
		{ kind: "dentist", count: 3, address: "5 Rue Fictive 75001 Paris", place: "75101", lat: 48.8612, lon: 2.3381 },
		{ kind: "dentist", count: 1, address: "2 Rue Imaginaire 75011 Paris", place: "75111", lat: 48.8576, lon: 2.3792 },
		{ kind: "optician", count: 1, address: "8 Rue Imaginaire 75011 Paris", place: "75111", lat: 48.8581, lon: 2.3799 },
		{ kind: "audiologist", count: 2, address: "9 Rue Imaginaire 75011 Paris", place: "75111", lat: 48.8583, lon: 2.3801 },
		{ kind: "clinic", name: "CLINIQUE FICTIVE", category: "Établissement de soins chirurgicaux, privé", address: "6 Rue Inventée 75020 Paris", place: "75120", lat: 48.8639, lon: 2.3979 },
		{ kind: "health-centre", name: "CENTRE DE SANTE FICTIF", category: "Centre de santé", address: "3 Rue Inventée 75020 Paris", place: "75120", lat: 48.8644, lon: 2.3987 },
		{ kind: "dentist", count: 2, address: "4 Rue Inventée 75020 Paris", place: "75120", lat: 48.8651, lon: 2.3994 },
		{ kind: "optician", count: 1, address: "3 Rue Imaginaire 78000 Versailles", place: "78646", lat: 48.8049, lon: 2.1301 },
		{ kind: "dentist", count: 1, address: "7 Rue Fictive 92100 Boulogne-Billancourt", place: "92012", lat: 48.8353, lon: 2.2410 },
	],
};

/** The same file with this many more dentists' addresses in the 14th district. */
export function crowdedCareFile(more: number): CareFile
{
	const crowd: CarePoint[] = Array.from({ length: more }, (_, index) => ({
		kind: "dentist",
		count: 1,
		address: `${index + 1} Rue Fictive 75014 Paris`,
		place: "75114",
		lat: 48.83,
		lon: 2.32,
	}));

	return {
		...CARE_FILE,
		places: { ...CARE_FILE.places, "75114": { name: "14e arrondissement", department: "75", grandParis: true } },
		points: [...CARE_FILE.points.slice(0, 2), ...crowd, ...CARE_FILE.points.slice(2)],
	};
}
