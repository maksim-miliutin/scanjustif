import type { OpenProblem } from "./openDocument.ts";

export const PROBLEM_MESSAGES: Record<OpenProblem, string> = {
	empty: "Ce fichier est vide.",
	"too-large": "Fichier trop volumineux : 20 Mio au plus.",
	"too-many-pixels": "Image trop grande : 64 mégapixels au plus. Réduisez-la ou recadrez-la.",
	"too-many-pages": "Ce PDF a plus de 10 pages.",
	heic: "Les photos HEIC ne sont pas prises en charge. Utilisez une image JPG ou un PDF.",
	unsupported: "Ce format n’est pas pris en charge. Utilisez un PDF ou une image JPG, PNG ou WebP.",
	password: "Ce PDF est protégé par un mot de passe.",
	unreadable: "Ce fichier est illisible.",
};
