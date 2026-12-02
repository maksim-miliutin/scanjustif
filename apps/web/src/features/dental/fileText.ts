import { PROBLEM_MESSAGES } from "../capture/text.ts";
import type { QuoteFileProblem } from "./readQuoteFile.ts";

export const FILE_MESSAGES: Record<QuoteFileProblem, string> = {
	...PROBLEM_MESSAGES,
	picture: "La photo d’un devis ne se lit pas encore. Choisissez le PDF du devis, ou saisissez les valeurs.",
	"no-text": "Ce PDF ne contient pas de texte, comme un devis scanné. Saisissez les valeurs.",
	"no-table": "Le tableau « Traitement proposé » n’a pas été reconnu dans ce PDF. Saisissez les valeurs.",
};
