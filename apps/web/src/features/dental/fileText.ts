import { PROBLEM_MESSAGES } from "../capture/text.ts";
import type { QuoteFileProblem } from "./readQuoteFile.ts";

export const FILE_MESSAGES: Record<QuoteFileProblem, string> = {
	...PROBLEM_MESSAGES,
	failed: "La lecture de l’image a échoué. Réessayez, ou saisissez les valeurs.",
	cancelled: "Lecture annulée.",
	"no-table": "Le tableau « Traitement proposé » n’a pas été reconnu dans ce PDF. Saisissez les valeurs.",
	"no-table-picture":
		"Le tableau « Traitement proposé » n’a pas été reconnu sur l’image. Photographiez la page entière, à plat, droite, nette et sans ombre, ou saisissez les valeurs.",
};
