import { readCsv, writeCsv } from "../../src/domain/care/csv.ts";

// Fictitious lines of the two directories, for the tests of the care script.
// Every name, number, phone and address in them is invented.

// The columns the script reads, and the ones it must leave alone.
export const RPPS_HEADER = [
	"Identifiant PP",
	"Nom d'exercice",
	"Prénom d'exercice",
	"Code profession",
	"Raison sociale site",
	"Enseigne commerciale site",
	"Numéro Voie (coord. structure)",
	"Indice répétition voie (coord. structure)",
	"Libellé type de voie (coord. structure)",
	"Libellé Voie (coord. structure)",
	"Code postal (coord. structure)",
	"Code commune (coord. structure)",
	"Téléphone (coord. structure)",
	"Code genre activité",
];

// A dentist in the 20th district.
export const DENTIST: Record<string, string> = {
	"Identifiant PP": "10000000001",
	"Nom d'exercice": "FICTIVENOM",
	"Prénom d'exercice": "CAMILLE",
	"Code profession": "40",
	"Raison sociale site": "SELARL DOCTEUR FICTIVENOM",
	"Enseigne commerciale site": "CABINET FICTIVENOM",
	"Numéro Voie (coord. structure)": "39",
	"Libellé type de voie (coord. structure)": "Avenue",
	"Libellé Voie (coord. structure)": "FICTIVE",
	"Code postal (coord. structure)": "75020",
	"Code commune (coord. structure)": "75120",
	"Téléphone (coord. structure)": "0100000000",
	"Code genre activité": "GENR01",
};

/** One line of the RPPS file: the header's columns, in order, with this row's values. */
export function rppsLine(changes: Record<string, string> = {}): string
{
	const row = { ...DENTIST, ...changes };

	return RPPS_HEADER.map((name) => row[name] ?? "").join("|");
}

export const RPPS_HEADER_LINE = RPPS_HEADER.join("|");

type Address = {
	usageAdresse: string;
	numeroVoie: string;
	typeVoie: string;
	libelleVoie: string;
	ligneQuatre: string;
	cogCommune: string;
	codePostal: string;
	coordonneesGeographique?: Record<string, string>;
};

// A health centre in the 15th district, placed by FINESS+.
const CENTRE_ADDRESS: Address = {
	usageAdresse: "03",
	numeroVoie: "12",
	typeVoie: "R",
	libelleVoie: "FICTIVE",
	ligneQuatre: "12 RUE FICTIVE",
	cogCommune: "75115",
	codePostal: "75015",
	coordonneesGeographique: {
		directionLatitude: "48.841234",
		directionLongitude: "2.301234",
		scoreBAN: "0.97",
	},
};

/** One line of the NDJSON cut from FINESS+: an open health centre in the 15th district, run by an association. */
export function finessLine(changes: Record<string, unknown> = {}, address: Partial<Address> = {}): string
{
	return JSON.stringify({
		informationsGeneralesEGE: {
			numFinessEge: "750000001",
			nomEgeCourt: "CDS FICTIF",
			nomEgeLong: "CENTRE DE SANTE FICTIF",
		},
		categorieentiteGeographiqueExercice: "124",
		etatObjet: "A",
		adresse: [{ ...CENTRE_ADDRESS, ...address }],
		// Copied by the filter from the legal entity: an association.
		statutJuridiqueEj: "60",
		...changes,
	});
}

// The columns the geocoder adds to the lines it was sent.
const ANSWER_HEADER = [
	"key", "street", "postcode", "citycode",
	"latitude", "longitude", "result_label", "result_score", "result_type", "result_id", "result_citycode",
];

/**
 * The geocoder's answer to a request: every address found at its number with a score of
 * 0.95, unless `changes` says otherwise for that street.
 */
export function geocoderAnswer(request: string, changes: (street: string) => Record<string, string> = () => ({})): string
{
	const [, ...rows] = readCsv(request);

	return writeCsv([ANSWER_HEADER, ...rows.map(([key = "", street = "", postcode = "", citycode = ""]) =>
	{
		const answer: Record<string, string> = {
			key,
			street,
			postcode,
			citycode,
			latitude: "48.8500123",
			longitude: "2.3500456",
			result_label: `${street} ${postcode} Paris`,
			result_score: "0.95",
			result_type: "housenumber",
			result_id: key,
			result_citycode: citycode,
			...changes(street),
		};

		return ANSWER_HEADER.map((name) => answer[name] ?? "");
	})]);
}
