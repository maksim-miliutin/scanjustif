import { fieldFromReadings, type Reading } from "../documents/field.ts";
import { findAmounts, isLoneAmount } from "../documents/money.ts";
import { plainForm } from "../documents/text.ts";
import type { DocumentPage, Field, RecognizedLine } from "../documents/types.ts";
import type { ReceiptDraft } from "./types.ts";

type Role =
	| "loyalty"
	| "pre-authorisation"
	| "change"
	| "subtotal"
	| "discount"
	| "tendered"
	| "total"
	| "card"
	| "tax"
	| "bare-total";

export type ReceiptAmounts = Pick<
	ReceiptDraft,
	"totalCents" | "subtotalCents" | "discountCents" | "tenderedCents" | "cardCents" | "changeCents"
>;

// A line takes the first role that matches. The order is what keeps SOUS-TOTAL, TOTAL CB
// and TOTAL TVA from being read as the purchase total.
const ROLES: readonly (readonly [Role, RegExp])[] = [
	["loyalty", /\b(FIDELITE|CAGNOTTE|BONUS|POINTS?)\b/],
	["pre-authorisation", /\bPRE[ -]?AUTORISATION\b/],
	["change", /\b(RENDUE?S?|A RENDRE|MONNAIE)\b/],
	["subtotal", /\bSOUS[ -]?TOTAL\b|\bTOTAL AVANT (REMISE|REDUCTION)\b/],
	["discount", /^(?!.*\bAPRES\b).*\b(REMISE|REDUCTION|RABAIS)\b/],
	["tendered", /\b(ESPECES|CHEQUES?|TITRES?[ -]RESTAURANT|TICKETS?[ -]RESTAURANT)\b/],
	["total", /\b(TOTAL T\.?T\.?C|(TOTAL|NET|MONTANT) A (PAYER|REGLER)|MONTANT TTC|TOTAL APRES (REMISE|REDUCTION))\b|^A (PAYER|REGLER)\b/],
	["card", /\b(CB|CARTE|VISA|MASTERCARD|SANS CONTACT)\b/],
	["tax", /\b(TVA|T\.V\.A|HT|H\.T|TAXES?)\b/],
	["bare-total", /\bTOTAL\b/],
];

function roleOf(text: string): Role | null
{
	const plain = plainForm(text);

	return ROLES.find(([, pattern]) => pattern.test(plain))?.[0] ?? null;
}

// The amount sits on the label's own line, or alone on the line right after it.
function readingsAt(lines: readonly RecognizedLine[], index: number): Reading<number>[]
{
	const label = lines[index];
	if (label === undefined)
	{
		return [];
	}

	let holder = label;
	let lineIds = [label.id];
	if (findAmounts(label.text).length === 0)
	{
		const next = lines[index + 1];
		if (next === undefined || !isLoneAmount(next.text))
		{
			return [];
		}

		holder = next;
		lineIds = [label.id, next.id];
	}

	return findAmounts(holder.text).map(({ cents, doubtful }) => ({ value: cents, doubtful, lineIds }));
}

function collect(lines: readonly RecognizedLine[]): Map<Role, Reading<number>[]>
{
	const found = new Map<Role, Reading<number>[]>();
	lines.forEach((line, index) =>
	{
		const role = roleOf(line.text);
		if (role === null)
		{
			return;
		}

		// A discount is printed with or without a minus. Elsewhere a minus is suspicious.
		const readings = readingsAt(lines, index).map((reading) => ({
			...reading,
			value: Math.abs(reading.value),
			doubtful: reading.doubtful === true || (role !== "discount" && reading.value < 0),
		}));
		found.set(role, [...(found.get(role) ?? []), ...readings]);
	});

	return found;
}

function onlyClean(readings: readonly Reading<number>[]): number | null
{
	const [first, ...others] = readings;
	if (first === undefined || others.length > 0 || first.doubtful === true)
	{
		return null;
	}

	return first.value;
}

// An absent line counts as nothing. A doubtful or repeated one means nothing is proven.
function amountPaid(of: (role: Role) => readonly Reading<number>[]): number | null
{
	if (of("tendered").length === 0 && of("card").length === 0)
	{
		return null;
	}

	const part = (role: Role) => (of(role).length === 0 ? 0 : onlyClean(of(role)));
	const given = part("tendered");
	const byCard = part("card");
	const returned = part("change");
	if (given === null || byCard === null || returned === null)
	{
		return null;
	}

	return given + byCard - returned;
}

export function readAmounts({ page, lines }: Pick<DocumentPage, "page" | "lines">): ReceiptAmounts
{
	const found = collect(lines);
	const of = (role: Role) => found.get(role) ?? [];

	// Two payment lines may need adding up, so only a single line is ever suggested.
	const single = (role: Role): Field<number> => fieldFromReadings(page, of(role), of(role).length === 1);

	const subtotal = onlyClean(of("subtotal"));
	const discount = onlyClean(of("discount"));
	const paid = amountPaid(of);
	const confirmedByContext = (total: number) =>
		paid === total || (subtotal !== null && discount !== null && subtotal - discount === total);

	let totalCents: Field<number>;
	if (of("total").length > 0)
	{
		totalCents = fieldFromReadings(page, of("total"), true);
	}
	else if (of("bare-total").length > 0)
	{
		const bare = of("bare-total");
		totalCents = fieldFromReadings(page, bare, bare.every((reading) => confirmedByContext(reading.value)));
	}
	else
	{
		totalCents = fieldFromReadings(page, of("card"), false);
	}

	return {
		totalCents,
		subtotalCents: single("subtotal"),
		discountCents: single("discount"),
		tenderedCents: single("tendered"),
		cardCents: single("card"),
		changeCents: single("change"),
	};
}
