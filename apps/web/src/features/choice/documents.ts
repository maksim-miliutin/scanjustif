export type Kind = "dental" | "optical" | "hearing" | "invoice" | "care" | "receipt";

export type DocumentChoice = {
	kind: Kind;
	/** Its address in the page, so that the back button of the browser returns to the list. */
	hash: string;
	title: string;
	/** One line under the title: what the check looks at. */
	about: string;
};

export const GROUPS: readonly { name: string; documents: readonly DocumentChoice[] }[] = [
	{
		name: "Santé",
		documents: [
			{
				kind: "dental",
				hash: "#devis-dentaire",
				title: "Devis dentaire",
				about: "Honoraires limites et remboursements, avant de signer.",
			},
			{
				kind: "optical",
				hash: "#devis-optique",
				title: "Devis d’optique",
				about: "Offre 100 % santé et prix limites des lunettes.",
			},
			{
				kind: "hearing",
				hash: "#devis-auditif",
				title: "Devis d’aides auditives",
				about: "Prix limites et renouvellement, oreille par oreille.",
			},
			{
				kind: "invoice",
				hash: "#facture-de-soins",
				title: "Facture de soins",
				about: "Cabinet, clinique ou hôpital : forfaits et frais.",
			},
			{
				kind: "care",
				hash: "#carte-des-soins",
				title: "Carte des soins, Île-de-France",
				about: "Dentistes, opticiens, audioprothésistes, hôpitaux et cliniques.",
			},
		],
	},
	{
		name: "Achats",
		documents: [
			{
				kind: "receipt",
				hash: "#ticket-de-caisse",
				title: "Ticket de caisse",
				about: "Total, monnaie rendue et remise d’un ticket.",
			},
		],
	},
];

const ALL = GROUPS.flatMap((group) => group.documents);

/** The document an address opens, or null for the list. */
export function kindOfHash(hash: string): Kind | null
{
	return ALL.find((each) => each.hash === hash)?.kind ?? null;
}

export function choiceOf(kind: Kind): DocumentChoice
{
	return ALL.find((each) => each.kind === kind)!;
}
