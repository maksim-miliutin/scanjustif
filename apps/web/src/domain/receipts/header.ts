import { findDates } from "../documents/dates.ts";
import { fieldFromReadings, type Reading } from "../documents/field.ts";
import { findAmounts } from "../documents/money.ts";
import { plainForm } from "../documents/text.ts";
import type { DocumentPage, Field } from "../documents/types.ts";

type Page = Pick<DocumentPage, "page" | "lines">;

const HEADER_LINES = 6;

// A bare TOTAL is deliberately absent: TOTAL ACCESS is a chain of petrol stations.
const NOT_A_MERCHANT: readonly RegExp[] = [
	/\b(MERCI|BIENVENUE|AU REVOIR|BONNE JOURNEE)\b/,
	/\b(TICKET|CAISSE|CAISSIER|FACTURE|RECU|DUPLICATA|COPIE|CLIENT|VENDEUR)\b/,
	/\b(SIRET|SIREN|RCS|APE|NAF|TVA)\b/,
	/\b(TEL|TELEPHONE|FAX)\b|WWW\.|HTTP|@/,
	/\b(RUE|AVENUE|AV|BOULEVARD|BD|PLACE|CHEMIN|ROUTE|ALLEE|IMPASSE|QUAI|COURS|ZAC|CENTRE COMMERCIAL)\b|\b\d{5}\b/,
	/\b(CB|CARTE|BANCAIRE|VISA|MASTERCARD|SANS CONTACT|TERMINAL|TPE|AID|DEBIT|CREDIT)\b/,
	// Column headings above the articles, and the kind of sale.
	/^(ARTICLES?|DESIGNATION|LIBELLE)\b.*\b(PRIX|TTC|MONTANT|QTE)\b/,
	/\bVENTE AU COMPTOIR\b/,
];

const NOT_THE_PURCHASE_DAY =
	/\b(VALABLE|VALIDITE|JUSQU|EXPIR|RETOUR|ECHANGE|DUPLICATA|REIMPRESSION|REIMPRIME|OFFRE|PROMO|SOLDES|AVANT LE|A PARTIR|PROCHAIN)/;

const PURCHASE_MARK = /\bDATE\b|\b\d{1,2} ?[:H] ?\d{2}\b/;

const CURRENCIES: readonly (readonly [string, RegExp])[] = [
	["EUR", /€|(?<![A-Z])EUR(?:OS?)?(?![A-Z])/],
	["CHF", /(?<![A-Z])CHF(?![A-Z])/],
	["GBP", /£|(?<![A-Z])GBP(?![A-Z])/],
	["USD", /\$|(?<![A-Z])USD(?![A-Z])/],
];

function looksLikeName(text: string): boolean
{
	const letters = text.match(/\p{L}/gu)?.length ?? 0;
	const digits = text.match(/\d/g)?.length ?? 0;
	if (letters < 3 || letters <= digits || findDates(text).length > 0)
	{
		return false;
	}

	const plain = plainForm(text);

	return !NOT_A_MERCHANT.some((pattern) => pattern.test(plain));
}

/** Only the lines above the first price are considered. A logo-only name stays missing. */
export function readMerchant({ page, lines }: Page): Field<string>
{
	const firstPrice = lines.findIndex((line) => findAmounts(line.text).length > 0);
	const end = firstPrice === -1 ? HEADER_LINES : Math.min(firstPrice, HEADER_LINES);
	const names = lines
		.slice(0, end)
		.filter((line) => looksLikeName(line.text))
		.map((line) => ({ value: line.text, lineIds: [line.id] }));

	return fieldFromReadings(page, names, names.length === 1);
}

export function readPurchaseDate({ page, lines }: Page): Field<string>
{
	const marked: Reading<string>[] = [];
	const others: Reading<string>[] = [];
	for (const line of lines)
	{
		const plain = plainForm(line.text);
		if (NOT_THE_PURCHASE_DAY.test(plain))
		{
			continue;
		}

		const target = PURCHASE_MARK.test(plain) ? marked : others;
		for (const { iso, doubtful } of findDates(line.text))
		{
			target.push({ value: iso, doubtful, lineIds: [line.id] });
		}
	}

	return fieldFromReadings(page, marked.length > 0 ? marked : others, true);
}

export function readCurrency({ page, lines }: Page): Field<string>
{
	const readings = lines.flatMap((line) =>
	{
		const plain = plainForm(line.text);

		return CURRENCIES.filter(([, pattern]) => pattern.test(plain)).map(([code]) => ({
			value: code,
			lineIds: [line.id],
		}));
	});

	return fieldFromReadings(page, readings, readings.every((reading) => reading.value === "EUR"));
}
