export type Kind = "dental" | "invoice" | "receipt";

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
				about: "Avant de signer : honoraires limites, bases de remboursement et questions au dentiste.",
			},
			{
				kind: "invoice",
				hash: "#facture-de-soins",
				title: "Facture de soins",
				about: "Cabinet, clinique ou hôpital : forfaits et frais à vérifier avant de payer.",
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
