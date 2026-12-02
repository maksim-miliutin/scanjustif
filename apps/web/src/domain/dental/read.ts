import { findDates } from "../documents/dates.ts";
import { findAmounts, formatCents } from "../documents/money.ts";
import { plainForm } from "../documents/text.ts";
import type { DocumentPage, LinePart, RecognizedLine } from "../documents/types.ts";
import { emptyEntry, emptyLine, type Entry, type LineEntry, type QuoteEntry } from "./review.ts";
import type { DocumentFieldName, LineFieldName } from "./types.ts";

type Page = Pick<DocumentPage, "page" | "lines">;

/** The columns of the printed table that the form has a place for. */
type Role = Exclude<LineFieldName, "deviceCents">;

export type QuoteReading =
	| { found: true; entry: QuoteEntry; lineCount: number; pages: readonly number[] }
	| { found: false };

// A line made at least half of these words belongs to the headings of a table.
const HEADING_WORDS = new Set([
	"N", "NO", "NUMERO", "DE", "DU", "D", "L", "LA", "OU", "ET", "PAR", "VOTRE",
	"TRAITEMENT", "DENT", "DENTS", "LOCALISATION", "COTATION", "CCAM", "NGAP", "ACTE", "ACTES", "HN",
	"NATURE", "MATERIAUX", "MATERIAU", "UTILISES", "PANIER", "HONORAIRES", "HONORAIRE", "LIMITE", "LIMITES",
	"FACTURATION", "DONT", "PRIX", "VENTE", "DISPOSITIF", "MEDICAL", "BASE", "REMBOURSEMENT", "REMBOURSEME",
	"NT", "MONTANT", "REMBOURSE", "NON", "ASSURANCE", "MALADIE", "OBLIGATOIRE", "REALISE", "PRATICIEN",
]);

// Checked in this order, because a heading can hold a word of a later one.
const ROLES: readonly (readonly [Role, RegExp])[] = [
	["treatment", /\bTRAITEMENT\b/],
	["tooth", /\bDENTS?\b|\bLOCALISATION\b/],
	["code", /\bCOTATION\b|\bCCAM\b/],
	["nature", /\bNATURE\b/],
	["material", /\bMATERIAUX?\b/],
	["panier", /\bPANIER\b/],
	["limitCents", /\bLIMITES?\b/],
	["feeCents", /\bDONT\b|\bVENTE\b|\bDISPOSITIF\b/],
	["base", /\bBASE\b/],
	["restCents", /\bNON\b/],
	["amoCents", /\bMONTANT\b|\bREMBOURSE\b/],
];

// The alternatives have no basket and say who carries them out: their acts are not proposed.
const REQUIRED: readonly Role[] = ["code", "nature", "panier", "feeCents", "base", "amoCents", "restCents"];

const ALTERNATIVES = /\bREALISE\b/;

/** A line that holds one of these is an act. Without them, it continues the act next to it. */
const KEY: readonly Role[] = ["code", "panier", "limitCents", "feeCents", "base", "amoCents", "restCents"];

const MONEY = new Set<Role>(["limitCents", "feeCents", "base", "amoCents", "restCents"]);

// The acts end at their total, or where the alternatives or the signatures begin.
const TOTAL = /\bTOTAL\b/;

const STOP = /^(INFORMATION ALTERNATIVE|ACTES? (SANS|EN) RESTE A CHARGE|LE PATIENT|DATE ET SIGNATURE|SIGNATURE)/;

/** Pieces of one line that touch, as words of one cell do, merged into a single run. */
type Run = { text: string; left: number; right: number };

type Column = { role: Role | null; start: number; end: number };

const charWidth = (run: Run) => (run.right - run.left) / Math.max(1, run.text.length);

function runsOf(parts: readonly LinePart[]): Run[]
{
	const runs: Run[] = [];
	for (const part of [...parts].sort((first, second) => first.left - second.left))
	{
		const last = runs.at(-1);
		const gap = last === undefined ? Number.POSITIVE_INFINITY : part.left - last.right;
		// A space between words is narrower than a character. Cells stand further apart.
		if (last !== undefined && gap <= charWidth(last))
		{
			last.text += gap > 0.25 * charWidth(last) ? ` ${part.text}` : part.text;
			last.right = Math.max(last.right, part.right);
		}
		else
		{
			runs.push({ ...part });
		}
	}

	return runs;
}

/** At least half the words are words of the headings: a photo is read with mistakes. */
function isHeading(line: RecognizedLine): boolean
{
	const words = plainForm(line.text).split(/[^A-Z0-9]+/).filter((word) => word !== "");
	const known = words.filter((word) => HEADING_WORDS.has(word)).length;

	return line.parts !== undefined && words.length > 0 && known * 2 >= words.length;
}

// A photo may give up to this many unreadable lines among the headings.
const NOISE = 3;

/**
 * Where the headings that start at a line end: after their last heading line. The first
 * amount belongs to the acts, so a note below them in the words of the headings stays out.
 */
function headingsEnd(lines: readonly RecognizedLine[], start: number): number
{
	let end = start + 1;
	for (let at = start + 1; at < lines.length && at - end < NOISE; at++)
	{
		const line = lines[at]!;
		if (findAmounts(line.text).length > 0)
		{
			break;
		}

		if (isHeading(line))
		{
			end = at + 1;
		}
	}

	return end;
}

/** Headings stacked in one cell overlap across the page. Each group becomes a column. */
function columnsOf(headings: readonly RecognizedLine[]): Column[] | null
{
	const groups: { left: number; right: number; texts: string[] }[] = [];
	const runs = headings.flatMap((line) => runsOf(line.parts ?? [])).sort((first, second) => first.left - second.left);
	for (const run of runs)
	{
		const group = groups.find((each) => run.left < each.right && each.left < run.right);
		if (group === undefined)
		{
			groups.push({ left: run.left, right: run.right, texts: [run.text] });
		}
		else
		{
			group.left = Math.min(group.left, run.left);
			group.right = Math.max(group.right, run.right);
			group.texts.push(run.text);
		}
	}

	const texts = groups.map((group) => plainForm(group.texts.join(" ")));
	if (texts.some((text) => ALTERNATIVES.test(text)))
	{
		return null;
	}

	const roles: (Role | null)[] = groups.map(() => null);
	for (const [role, pattern] of ROLES)
	{
		const index = texts.findIndex((text, at) => roles[at] === null && pattern.test(text));
		if (index !== -1)
		{
			roles[index] = role;
		}
	}

	if (REQUIRED.some((role) => !roles.includes(role)))
	{
		return null;
	}

	// The name of the act starts at the left of its wide cell, so its column takes the whole gap.
	return groups.map((group, index) =>
	{
		const before = groups[index - 1];
		const after = groups[index + 1];
		const edge = (near: typeof group | undefined, side: "start" | "end") =>
		{
			if (near === undefined)
			{
				return side === "start" ? Number.NEGATIVE_INFINITY : Number.POSITIVE_INFINITY;
			}

			const nearRole = roles[groups.indexOf(near)];
			if (roles[index] === "nature")
			{
				return side === "start" ? near.right : near.left;
			}

			if (nearRole === "nature")
			{
				return side === "start" ? group.left : group.right;
			}

			return side === "start" ? (near.right + group.left) / 2 : (group.right + near.left) / 2;
		};

		return { role: roles[index] ?? null, start: edge(before, "start"), end: edge(after, "end") };
	});
}

function cellsOf(lines: readonly RecognizedLine[], columns: readonly Column[]): Map<Role, string>
{
	const cells = new Map<Role, string[]>();
	for (const line of lines)
	{
		for (const run of runsOf(line.parts ?? []))
		{
			const centre = (run.left + run.right) / 2;
			const role = columns.find((column) => column.start <= centre && centre < column.end)?.role;
			if (role !== null && role !== undefined)
			{
				cells.set(role, [...(cells.get(role) ?? []), run.text]);
			}
		}
	}

	return new Map([...cells].map(([role, texts]) => [role, texts.join(" ").replace(/\s+/g, " ").trim()]));
}

/** The text the form receives. A clear amount is written plainly, anything else as printed. */
function entryText(role: Role, printed: string): string
{
	const plain = plainForm(printed);
	if (plain.replace(/[€\s]/g, "") === "")
	{
		return "";
	}

	if (role === "panier")
	{
		return /^[1-4]$/.test(plain) ? plain : "";
	}

	if (role === "limitCents" && plain === "AUCUN")
	{
		return "Aucun";
	}

	if (role === "base" && plain === "NR")
	{
		return "NR";
	}

	const amounts = MONEY.has(role) ? findAmounts(printed) : [];
	const [only] = amounts;

	return amounts.length === 1 && only !== undefined && !only.doubtful && only.cents >= 0 ? formatCents(only.cents) : printed;
}

const middle = (line: RecognizedLine) => (line.polygon === null ? 0 : (line.polygon[0].y + line.polygon[2].y) / 2);

const height = (line: RecognizedLine) => (line.polygon === null ? 0 : line.polygon[2].y - line.polygon[0].y);

type PageTable = { rows: Map<Role, string>[]; totals: Map<Role, string> | null };

/** Lines that hold no act are added to the nearest act above or below, when close enough. */
function rowsOf(body: readonly RecognizedLine[], columns: readonly Column[]): Map<Role, string>[]
{
	const keys = body.filter((line) =>
	{
		const cells = cellsOf([line], columns);

		return KEY.some((role) => entryText(role, cells.get(role) ?? "") !== "");
	});
	const heights = body.map(height).sort((first, second) => first - second);
	const reach = 2.5 * (heights[Math.floor(heights.length / 2)] ?? 0);
	const members = new Map(keys.map((key) => [key, [key]]));
	for (const line of body.filter((each) => !keys.includes(each)))
	{
		const nearest = keys.reduce<RecognizedLine | undefined>((best, key) =>
			(best === undefined || Math.abs(middle(key) - middle(line)) < Math.abs(middle(best) - middle(line)) ? key : best), undefined);
		if (nearest !== undefined && Math.abs(middle(nearest) - middle(line)) <= reach)
		{
			members.get(nearest)?.push(line);
		}
	}

	return keys.map((key) => cellsOf([...(members.get(key) ?? [])].sort((first, second) => middle(first) - middle(second)), columns));
}

function tableOf(lines: readonly RecognizedLine[]): PageTable | null
{
	for (let start = 0; start < lines.length; start++)
	{
		if (!isHeading(lines[start]!))
		{
			continue;
		}

		const end = headingsEnd(lines, start);
		const columns = columnsOf(lines.slice(start, end));
		if (columns === null)
		{
			start = end;
			continue;
		}

		const body: RecognizedLine[] = [];
		let totals: Map<Role, string> | null = null;
		for (const line of lines.slice(end))
		{
			const plain = plainForm(line.text);
			if (STOP.test(plain))
			{
				break;
			}

			if (TOTAL.test(plain) && !cellsOf([line], columns).has("code"))
			{
				totals = cellsOf([line], columns);
				break;
			}

			if (line.parts !== undefined)
			{
				body.push(line);
			}
		}

		return { rows: rowsOf(body, columns), totals };
	}

	return null;
}

/** The first date printed after a label, such as "Date du devis". */
function dateAfter(pages: readonly Page[], label: string): string
{
	for (const line of pages.flatMap((page) => page.lines))
	{
		const plain = plainForm(line.text);
		const at = plain.indexOf(label);
		const [date] = at === -1 ? [] : findDates(plain.slice(at + label.length));
		if (date !== undefined)
		{
			return date.iso;
		}
	}

	return "";
}

const typed = (text: string): Entry => ({ text, absent: false });

const TOTAL_FIELDS: readonly (readonly [DocumentFieldName, Role])[] = [
	["totalFeeCents", "feeCents"],
	["totalBaseCents", "base"],
	["totalAmoCents", "amoCents"],
	["totalRestCents", "restCents"],
];

/**
 * Fills the form from the text of a quote: the table of proposed acts, its total and two
 * dates. Every value stays to be compared with the document. Who the patient is, the
 * manufacture and the alternatives are not read.
 */
export function readQuote(pages: readonly Page[]): QuoteReading
{
	const tables = pages.flatMap((page) =>
	{
		const table = tableOf(page.lines);

		return table === null ? [] : [{ page: page.page, ...table }];
	});
	if (tables.length === 0)
	{
		return { found: false };
	}

	const rows = tables.flatMap((table) => table.rows);
	const totals = tables.map((table) => table.totals).filter((each) => each !== null).at(-1) ?? new Map<Role, string>();
	const blank = emptyEntry();
	const document = { ...blank.document, quoteDate: typed(dateAfter(pages, "DATE DU DEVIS")), validUntil: typed(dateAfter(pages, "VALABLE JUSQU")) };
	for (const [field, role] of TOTAL_FIELDS)
	{
		document[field] = typed(entryText(role, totals.get(role) ?? ""));
	}

	const lines = rows.map((cells): LineEntry =>
	{
		const line = emptyLine();
		for (const [role, printed] of cells)
		{
			line[role] = typed(entryText(role, printed));
		}

		return line;
	});

	return {
		found: true,
		entry: { document, lines: lines.length > 0 ? lines : [emptyLine()] },
		lineCount: rows.length,
		pages: tables.map((table) => table.page),
	};
}
