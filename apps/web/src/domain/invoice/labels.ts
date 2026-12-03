/** Fees that the DGCCRF says a professional or an establishment of health cannot charge. */
export type ExtraFee = "file" | "appointment" | "cancellation" | "sending" | "report" | "archive" | "third-party";

/** Services without medical ground, charged only when the patient asked for them. */
export type OnRequest = "room" | "media" | "companion" | "comfort";

export type LineKind =
	| { kind: "daily-fee" }
	| { kind: "flat-participation" }
	| { kind: "extra-fee"; fee: ExtraFee }
	| { kind: "on-request"; service: OnRequest }
	| { kind: "other" };

/**
 * Words of a label, in order of precedence, on the label written without case, accents or
 * punctuation. A daily fee is named before anything a word of its label could suggest.
 */
const KINDS: readonly (readonly [RegExp, LineKind])[] = [
	[/\bforfait (journalier|hospitalier)\b|\bfjh?\b/, { kind: "daily-fee" }],
	[
		/\bpart(icipation)? forf(aitaire)?\b|\bforfait (actes? )?(lourds?|couteux)\b|\b(forfait|pf) (18|24|32)\b/,
		{ kind: "flat-participation" },
	],
	[
		/\bfrais (de |d )?(dossier|gestion|administratifs?|secretariat)\b|\b(ouverture|gestion|constitution) (de |du )?dossier\b/,
		{ kind: "extra-fee", fee: "file" },
	],
	[/\b(prise|frais) de (rendez vous|rdv)\b/, { kind: "extra-fee", fee: "appointment" }],
	[/\bannulation\b|\b(rendez vous|rdv) (non honore|manque)\b/, { kind: "extra-fee", fee: "cancellation" }],
	[/\b(envoi|expedition|affranchissement)\b|\bfrais (postaux|de port)\b/, { kind: "extra-fee", fee: "sending" }],
	[
		/\b(remise|edition|copie|delivrance) (du |de |des |d )?(compte rendu|cr|resultats?|images?|cliches?)\b/,
		{ kind: "extra-fee", fee: "report" },
	],
	[/\barchivage\b|\bconservation (du |des )?(dossier|images|resultats|cliches)\b/, { kind: "extra-fee", fee: "archive" }],
	[/\b(frais|supplement) (de |du |lies? au )?tiers payant\b/, { kind: "extra-fee", fee: "third-party" }],
	[
		/\bchambre (particuliere|individuelle|seule|privee)\b|\bch part\w*\b|\bsupplement chambre\b/,
		{ kind: "on-request", service: "room" },
	],
	[/\b(television|tv|telephone|wifi|wi fi|internet|multimedia)\b/, { kind: "on-request", service: "media" }],
	[/\baccompagnant(e|s|es)?\b|\baccompagnateurs?\b/, { kind: "on-request", service: "companion" }],
	[
		/\bforfait (ambulatoire|confort|hotelier|hotellerie|premium)\b|\bconciergerie\b|\bprestations? (hotelieres?|de confort)\b/,
		{ kind: "on-request", service: "comfort" },
	],
];

function plain(label: string): string
{
	return label
		.normalize("NFD")
		.replace(/\p{M}/gu, "")
		.toLowerCase()
		.replace(/[^a-z0-9]+/g, " ")
		.trim();
}

/** What a line is about, from the words of its label. */
export function kindOfLabel(label: string): LineKind
{
	const words = plain(label);

	return KINDS.find(([pattern]) => pattern.test(words))?.[1] ?? { kind: "other" };
}
