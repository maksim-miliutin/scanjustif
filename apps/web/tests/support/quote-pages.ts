import type { DocumentPage } from "../../src/domain/documents/types.ts";
import { linesFromPieces } from "../../src/integrations/pdf/lines.ts";

/**
 * Pages of invented quotes, built the way a PDF text layer arrives: loose pieces of text
 * placed on an A4 page turned sideways. Positions are in points from the top left.
 */
/** The width is measured on the blank form when given, guessed from the length otherwise. */
export type Item = { text: string; x: number; y: number; size?: number; width?: number };

/** How a program cuts its text into pieces. */
export type Cut = "cells" | "words" | "letters";

const WIDTH = 842;
const HEIGHT = 595;
const VIEW = { transform: [1, 0, 0, -1, 0, HEIGHT], width: WIDTH, height: HEIGHT, scale: 1 };

/** Helvetica averages about half its size per character. */
const widthOf = (text: string, size: number) => text.length * size * 0.5;

const widthOfItem = (item: Item) => item.width ?? widthOf(item.text, item.size ?? 7);

function cut(item: Item, how: Cut): Item[]
{
	if (how === "cells")
	{
		return [item];
	}

	const step = widthOfItem(item) / item.text.length;
	const pieces: Item[] = [];
	let x = item.x;
	for (const word of item.text.split(" "))
	{
		if (how === "words")
		{
			pieces.push({ ...item, text: word, x, width: word.length * step });
		}
		else
		{
			[...word].forEach((letter, index) => pieces.push({ ...item, text: letter, x: x + index * step, width: step }));
		}

		x += (word.length + 1) * step;
	}

	return pieces;
}

export function pageOf(page: number, items: readonly Item[], how: Cut = "cells"): Pick<DocumentPage, "page" | "lines">
{
	const pieces = items.flatMap((item) => cut(item, how)).map((item) => ({
		str: item.text,
		transform: [item.size ?? 7, 0, 0, item.size ?? 7, item.x, HEIGHT - item.y],
		width: widthOfItem(item),
	}));

	return { page, lines: linesFromPieces(pieces, VIEW) };
}

/** The headings of the treatment table, where the blank form of ameli prints them. */
const OFFICIAL_HEADINGS: readonly Item[] = [
	{ text: "Traitement proposé -", x: 27, y: 86 },
	{ text: "Description précise et détaillée des actes", x: 149, y: 86 },
	{ text: "Honoraires", x: 606, y: 101, width: 39 },
	{ text: "Base de", x: 667, y: 101, width: 29 },
	{ text: "Montant", x: 725, y: 101, width: 29 },
	{ text: "Montant", x: 781, y: 101, width: 29 },
	{ text: "N° dent", x: 61, y: 110, width: 27 },
	{ text: "Cotation", x: 129, y: 110, width: 30 },
	{ text: "Matériaux", x: 480, y: 110, width: 35 },
	{ text: "Honoraires", x: 552, y: 110, width: 39 },
	{ text: "dont prix de", x: 604, y: 110, width: 44 },
	{ text: "remboursement", x: 654, y: 110, width: 56 },
	{ text: "remboursé", x: 721, y: 110, width: 38 },
	{ text: "non remboursé", x: 768, y: 110, width: 54 },
	{ text: "N° de", x: 31, y: 114, width: 20 },
	{ text: "Panier", x: 519, y: 114, width: 23 },
	{ text: "ou", x: 61, y: 119, width: 9 },
	{ text: "CCAM,NGAP ou", x: 114, y: 119, width: 60 },
	{ text: "Nature de l’acte", x: 302, y: 119, width: 56 },
	{ text: "utilisés", x: 485, y: 119, width: 25 },
	{ text: "limites", x: 561, y: 119, width: 23 },
	{ text: "vente du", x: 611, y: 119, width: 31 },
	{ text: "Assurance", x: 663, y: 119, width: 38 },
	{ text: "Assurance", x: 721, y: 119, width: 38 },
	{ text: "Assurance", x: 777, y: 119, width: 38 },
	{ text: "traitement", x: 23, y: 124, width: 36 },
	{ text: "(****)", x: 522, y: 124, width: 18 },
	{ text: "Localisation", x: 61, y: 128, width: 42 },
	{ text: "acte HN", x: 129, y: 128, width: 29 },
	{ text: "(**)", x: 493, y: 128, width: 12 },
	{ text: "de facturation", x: 548, y: 128, width: 49 },
	{ text: "dispositif", x: 610, y: 128, width: 31 },
	{ text: "Maladie", x: 668, y: 128, width: 28 },
	{ text: "Maladie", x: 726, y: 128, width: 28 },
	{ text: "Maladie", x: 781, y: 128, width: 28 },
	{ text: "médical", x: 612, y: 138, width: 28 },
	{ text: "obligatoire", x: 664, y: 138, width: 37 },
	{ text: "obligatoire(***)", x: 714, y: 138, width: 52 },
	{ text: "obligatoire", x: 777, y: 138, width: 37 },
];

/** One line of acts. A name given as several texts runs over several printed lines. */
export type Row = {
	treatment?: string;
	tooth?: string;
	code?: string;
	nature?: string | readonly string[];
	material?: string;
	panier?: string;
	limit?: string;
	fee?: string;
	base?: string;
	amo?: string;
	rest?: string;
};

export type Totals = { fee: string; base: string; amo: string; rest: string };

/** Where each cell starts, or ends for amounts, which sit on the right of their cell. */
type Grid = {
	headings: readonly Item[];
	centre: { treatment: number; tooth: number; code: number; material: number; panier: number };
	natureLeft: number;
	right: { limit: number; fee: number; base: number; amo: number; rest: number };
	firstRow: number;
	rowStep: number;
	totalRow: number;
};

export const OFFICIAL: Grid = {
	headings: OFFICIAL_HEADINGS,
	centre: { treatment: 41, tooth: 82, code: 143, material: 497, panier: 530 },
	natureLeft: 185,
	right: { limit: 596, fee: 640, base: 701, amo: 756, rest: 812 },
	firstRow: 152,
	rowStep: 15,
	totalRow: 259,
};

/** Headings worded as in the 2019 guide to the form, in cells of other widths. */
export const GUIDE: Grid = {
	headings: [
		{ text: "Traitement proposé", x: 92, y: 84, size: 8 },
		{ text: "Description précise et détaillée des actes", x: 265, y: 84 },
		...([
			[["Numéro de", "traitement"], 112],
			[["N° dent ou", "Localisation"], 160],
			[["Cotation", "CCAM,NGAP", "ou acte HN (*)"], 212],
			[["Nature de l'acte"], 335],
			[["Matériaux", "utilisés", "(**)"], 452],
			[["Panier", "(****)"], 482],
			[["Honoraires", "limite de", "facturation"], 516],
			[["Honoraires", "dont prix de", "vente du", "dispositif", "médical"], 563],
			[["Base de", "remboursement", "Assurance", "maladie", "obligatoire"], 614],
			[["Montant", "remboursé", "Assurance", "maladie", "obligatoire (***)"], 676],
			[["Montant non", "remboursé", "Assurance", "maladie", "obligatoire"], 742],
		] as const).flatMap(([words, centre]) =>
			words.map((text, index) => ({ text, x: centre - widthOf(text, 7) / 2, y: 96 + index * 8 }))),
	],
	centre: { treatment: 112, tooth: 160, code: 212, material: 452, panier: 482 },
	natureLeft: 240,
	right: { limit: 536, fee: 588, base: 640, amo: 706, rest: 778 },
	firstRow: 146,
	rowStep: 12,
	totalRow: 196,
};

const centred = (text: string, centre: number, y: number): Item => ({ text, x: centre - widthOf(text, 7) / 2, y });

const ending = (text: string, right: number, y: number): Item => ({ text, x: right - widthOf(text, 7), y });

/** "below": the name goes on under the other cells. "around": the other cells sit between its lines. */
export type Wrap = "below" | "around";

export function tableItems(grid: Grid, rows: readonly Row[], totals: Totals | null, wrap: Wrap = "below"): Item[]
{
	const items: Item[] = [...grid.headings];
	let top = grid.firstRow;
	for (const row of rows)
	{
		const add = (item: Item | null) => item !== null && item.text !== "" && items.push(item);
		const names = typeof row.nature === "string" ? [row.nature] : (row.nature ?? []);
		// A name on several lines makes its row taller.
		const extra = Math.max(0, names.length - 1) * 8;
		const y = wrap === "around" ? top + extra / 2 : top;
		top += grid.rowStep + extra;
		const first = wrap === "around" ? y - extra / 2 : y;
		names.forEach((name, line) => add({ text: name, x: grid.natureLeft, y: first + line * 8 }));
		const { centre, right } = grid;
		add(row.treatment === undefined ? null : centred(row.treatment, centre.treatment, y));
		add(row.tooth === undefined ? null : centred(row.tooth, centre.tooth, y));
		add(row.code === undefined ? null : centred(row.code, centre.code, y));
		add(row.material === undefined ? null : centred(row.material, centre.material, y));
		add(row.panier === undefined ? null : centred(row.panier, centre.panier, y));
		add(row.limit === undefined ? null : ending(row.limit, right.limit, y));
		add(row.fee === undefined ? null : ending(row.fee, right.fee, y));
		add(row.base === undefined ? null : ending(row.base, right.base, y));
		add(row.amo === undefined ? null : ending(row.amo, right.amo, y));
		add(row.rest === undefined ? null : ending(row.rest, right.rest, y));
	}

	if (totals !== null)
	{
		const y = grid.totalRow;
		const { right } = grid;
		items.push(
			{ text: "TOTAL € (des actes envisagés)", x: right.limit - 130, y },
			ending(totals.fee, right.fee, y),
			ending(totals.base, right.base, y),
			ending(totals.amo, right.amo, y),
			ending(totals.rest, right.rest, y),
		);
	}

	return items;
}

/** The identification block printed above the table on each page. Invented. */
export function identity(page: number): Item[]
{
	return [
		{ text: `Page ${page}/2`, x: 781, y: 30 },
		{ text: "Identification du chirurgien-dentiste traitant", x: 32, y: 33 },
		{ text: "Identification du patient", x: 412, y: 34 },
		{ text: "Nom et prénom : PATIENT FICTIF", x: 412, y: 48 },
		{ text: "Date de naissance : 01/02/1970", x: 638, y: 48 },
		{ text: "N° de Sécurité sociale du patient : FICTIF", x: 412, y: 62 },
	];
}

/** The first page of the form: dates and manufacture, nothing of the table. */
export function frontPage(quoteDate: string, validUntil: string): Item[]
{
	return [
		...identity(1),
		{ text: `Date du devis : ${quoteDate}`, x: 31, y: 150 },
		{ text: "Valable jusqu’au (sous réserve de modification réglementaire) :", x: 31, y: 162 },
		{ text: validUntil, x: 260, y: 162 },
		{ text: "Nom de l’organisme complémentaire : MUTUELLE FICTIVE", x: 412, y: 162 },
		{ text: "Description du traitement proposé :", x: 31, y: 190 },
		{ text: "Lieu de fabrication du dispositif médical : au sein de l’Union Européenne", x: 31, y: 240 },
	];
}

/** The alternatives under the table, with one act that would also be read if nothing stopped. */
export function alternatives(grid: Grid): Item[]
{
	return [
		{ text: "Information alternative thérapeutique -", x: 23, y: 282 },
		{ text: "en cas de reste à charge éventuel, une information sur des alternatives", x: 246, y: 282 },
		{ text: "Acte sans reste à charge", x: 27, y: 314 },
		...grid.headings.filter((item) => item.y > 90 && !/Panier|\(\*\*\*\*\)/.test(item.text)).map((item) => ({ ...item, y: item.y + 230 })),
		{ text: "Réalisé par", x: 826, y: 340 },
		centred("1", grid.centre.treatment, 390),
		centred("HBLD634", grid.centre.code, 390),
		{ text: "Couronne céramo-métallique", x: grid.natureLeft, y: 390 },
		ending("500,00 €", grid.right.fee, 390),
		ending("107,50 €", grid.right.base, 390),
		ending("64,50 €", grid.right.amo, 390),
		ending("435,50 €", grid.right.rest, 390),
		{ text: "Le patient ou son représentant légal reconnaît avoir eu la possibilité du choix", x: 27, y: 450 },
	];
}

/** Invented acts. */
export const QUOTE_ROWS: readonly Row[] = [
	{
		treatment: "1",
		tooth: "25",
		code: "HBLD491",
		nature: "Couronne céramo-métallique",
		material: "4",
		panier: "2",
		limit: "566,50 €",
		fee: "620,00 €",
		base: "120,00 €",
		amo: "72,00 €",
		rest: "548,00 €",
	},
	{
		treatment: "1",
		tooth: "25",
		code: "HBLD745",
		nature: "Inlay core",
		material: "2",
		panier: "2",
		limit: "150,00 €",
		fee: "150,00 €",
		base: "90,00 €",
		amo: "54,00 €",
		rest: "96,00 €",
	},
	{
		treatment: "2",
		tooth: "36",
		code: "HN",
		nature: "Acte hors nomenclature",
		panier: "3",
		limit: "Aucun",
		fee: "80,00 €",
		base: "NR",
		amo: "0,00 €",
		rest: "80,00 €",
	},
];

export const QUOTE_TOTALS: Totals = { fee: "850,00 €", base: "210,00 €", amo: "126,00 €", rest: "724,00 €" };

/** What the form receives for QUOTE_ROWS, without the empty fields. */
export const FORM_ROWS = [
	{
		treatment: "1",
		tooth: "25",
		code: "HBLD491",
		nature: "Couronne céramo-métallique",
		material: "4",
		panier: "2",
		limitCents: "566,50",
		feeCents: "620,00",
		base: "120,00",
		amoCents: "72,00",
		restCents: "548,00",
	},
	{
		treatment: "1",
		tooth: "25",
		code: "HBLD745",
		nature: "Inlay core",
		material: "2",
		panier: "2",
		limitCents: "150,00",
		feeCents: "150,00",
		base: "90,00",
		amoCents: "54,00",
		restCents: "96,00",
	},
	{
		treatment: "2",
		tooth: "36",
		code: "HN",
		nature: "Acte hors nomenclature",
		panier: "3",
		limitCents: "Aucun",
		feeCents: "80,00",
		base: "NR",
		amoCents: "0,00",
		restCents: "80,00",
	},
];

export const FORM_TOTALS = { totalFeeCents: "850,00", totalBaseCents: "210,00", totalAmoCents: "126,00", totalRestCents: "724,00" };

/** The invented quote of fixtures/devis-fictif.pdf: a front page, then the table and the alternatives. */
export function inventedQuote(): Item[][]
{
	const mark = { text: "DEVIS FICTIF, INVENTÉ POUR LES TESTS", x: 330, y: 18 };

	return [
		[mark, ...frontPage("20/11/2026", "20/02/2027")],
		[mark, ...identity(2), ...tableItems(OFFICIAL, QUOTE_ROWS, QUOTE_TOTALS), ...alternatives(OFFICIAL)],
	];
}
