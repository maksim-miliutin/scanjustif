export type Kind = "dental" | "optical" | "hearing" | "invoice" | "care" | "receipt";

/** What a search engine or a shared link shows of a page: the title of its tab and a line under it. */
export type Head = {
	title: string;
	description: string;
};

export type DocumentChoice = {
	kind: Kind;
	/** The last part of its address: /devis-dentaire/, a page of its own for search engines and links. */
	slug: string;
	title: string;
	/** One line under the title: what the check looks at. */
	about: string;
	head: Head;
};

/** The head of the first screen, the list. */
const LIST_HEAD: Head = {
	title: "ScanJustif : vérifier un devis dentaire, d’optique ou auditif",
	description: "Vérifiez gratuitement un devis dentaire, d’optique ou d’aides auditives, une facture de soins ou un ticket de caisse. Le document reste sur votre appareil.",
};

export const GROUPS: readonly { name: string; documents: readonly DocumentChoice[] }[] = [
	{
		name: "Santé",
		documents: [
			{
				kind: "dental",
				slug: "devis-dentaire",
				title: "Devis dentaire",
				about: "Honoraires limites et remboursements, avant de signer.",
				head: {
					title: "Vérifier un devis dentaire : honoraires limites · ScanJustif",
					description: "Lisez votre devis dentaire, en PDF, en photo ou à la main : chaque acte est comparé aux honoraires limites, avec les questions à poser avant de signer.",
				},
			},
			{
				kind: "optical",
				slug: "devis-optique",
				title: "Devis d’optique",
				about: "Offre 100 % santé et prix limites des lunettes.",
				head: {
					title: "Vérifier un devis d’opticien : offre 100 % santé · ScanJustif",
					description: "Recopiez l’offre 100 % santé du devis de votre opticien : montures et verres comparés aux prix limites, avec les questions à poser. Rien n’est envoyé.",
				},
			},
			{
				kind: "hearing",
				slug: "devis-auditif",
				title: "Devis d’aides auditives",
				about: "Prix limites et renouvellement, oreille par oreille.",
				head: {
					title: "Vérifier un devis d’aides auditives · ScanJustif",
					description: "Recopiez l’offre 100 % santé du devis de votre audioprothésiste : prix limites et renouvellement vérifiés, oreille par oreille. Rien n’est envoyé.",
				},
			},
			{
				kind: "invoice",
				slug: "facture-de-soins",
				title: "Facture de soins",
				about: "Cabinet, clinique ou hôpital : forfaits et frais.",
				head: {
					title: "Facture de soins : les questions à poser · ScanJustif",
					description: "Recopiez la facture d’un cabinet, d’une clinique ou d’un hôpital, ligne par ligne : chaque ligne reconnue reçoit une question à poser. Rien n’est envoyé.",
				},
			},
			{
				kind: "care",
				slug: "carte-des-soins",
				title: "Carte des soins, Île-de-France",
				about: "Dentistes, opticiens, audioprothésistes, hôpitaux et cliniques.",
				head: {
					title: "Carte des soins en Île-de-France · ScanJustif",
					description: "Chirurgiens-dentistes, opticiens, audioprothésistes, hôpitaux, cliniques et centres de santé de Paris et d’Île-de-France, d’après les annuaires publics.",
				},
			},
		],
	},
	{
		name: "Achats",
		documents: [
			{
				kind: "receipt",
				slug: "ticket-de-caisse",
				title: "Ticket de caisse",
				about: "Total, monnaie rendue et remise d’un ticket.",
				head: {
					title: "Vérifier un ticket de caisse · ScanJustif",
					description: "Photographiez ou importez un ticket de caisse : ScanJustif refait le total, la monnaie rendue et la remise. Rien n’est envoyé ni enregistré.",
				},
			},
		],
	},
];

const ALL = GROUPS.flatMap((group) => group.documents);

/** The address of a document under the base of the site, which ends with a slash; the list is the base itself. */
export function addressOf(kind: Kind | null, base: string): string
{
	return kind === null ? base : `${base}${choiceOf(kind).slug}/`;
}

/** The document an address opens, with or without its last slash or index.html; null for the list or an address the site does not know. */
export function kindOfPath(pathname: string, base: string): Kind | null
{
	if (!pathname.startsWith(base))
	{
		return null;
	}

	const slug = pathname.slice(base.length).replace(/\/(index\.html)?$/, "");

	return ALL.find((each) => each.slug === slug)?.kind ?? null;
}

/** The document of a link made when the documents were opened by #devis-dentaire, before they had addresses of their own. */
export function kindOfOldHash(hash: string): Kind | null
{
	return ALL.find((each) => `#${each.slug}` === hash)?.kind ?? null;
}

export function choiceOf(kind: Kind): DocumentChoice
{
	return ALL.find((each) => each.kind === kind)!;
}

/** The title and the description of a page, for its head. */
export function headOf(kind: Kind | null): Head
{
	return kind === null ? LIST_HEAD : choiceOf(kind).head;
}
