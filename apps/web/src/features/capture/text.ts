import type { CameraProblem } from "../../integrations/camera/session.ts";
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

export const CAMERA_MESSAGES: Record<CameraProblem, string> = {
	insecure: "La caméra n’est disponible dans la page que sur une adresse sécurisée (HTTPS).",
	unsupported: "Ce navigateur ne donne pas accès à la caméra dans la page.",
	denied: "L’accès à la caméra a été refusé. Vous pouvez l’autoriser dans les réglages du navigateur.",
	missing: "Aucune caméra n’a été trouvée. Branchez une webcam, puis réessayez.",
	busy: "La caméra ne répond pas. Une autre application l’utilise peut-être.",
	ended: "La caméra s’est arrêtée.",
	failed: "La caméra n’a pas pu démarrer.",
};

export type ReadingProblem = "failed" | "empty";

export const READING_MESSAGES: Record<ReadingProblem, string> = {
	failed: "La lecture a échoué. Vous pouvez réessayer ou saisir les informations.",
	empty: "Aucun texte reconnu. Tournez ou rognez l’image, reprenez la photo, ou saisissez les informations.",
};
