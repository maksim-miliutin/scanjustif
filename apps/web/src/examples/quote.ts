import { emptyEntry, emptyLine, type Entry, type LineEntry, type QuoteEntry } from "../domain/dental/review.ts";
import type { DocumentFieldName, LineFieldName } from "../domain/dental/types.ts";

const typed = (text: string): Entry => ({ text, absent: false });

function filled<Name extends string>(
	blank: Record<Name, Entry>,
	values: Partial<Record<Name, string>>,
): Record<Name, Entry>
{
	const entry = { ...blank };
	for (const [name, text] of Object.entries(values) as [Name, string][])
	{
		entry[name] = typed(text);
	}

	return entry;
}

const line = (values: Partial<Record<LineFieldName, string>>): LineEntry => filled(emptyLine(), values);

const header: Partial<Record<DocumentFieldName, string>> = {
	quoteDate: "2026-11-20",
	validUntil: "2027-02-20",
	madeIn: "ue",
	subcontracting: "none",
	alternatives: "no",
	totalFeeCents: "850,00",
	totalBaseCents: "210,00",
	totalAmoCents: "126,00",
	totalRestCents: "724,00",
};

/** An invented quote. The screen labels it "Fictif". */
export function exampleQuote(): QuoteEntry
{
	return {
		document: filled(emptyEntry().document, header),
		lines: [
			line({
				treatment: "1",
				tooth: "25",
				code: "HBLD491",
				nature: "Couronne céramo-métallique",
				material: "céramique et métal",
				panier: "2",
				limitCents: "566,50",
				feeCents: "620,00",
				deviceCents: "250,00",
				base: "120,00",
				amoCents: "72,00",
				restCents: "548,00",
			}),
			line({
				treatment: "1",
				tooth: "25",
				code: "HBLD745",
				nature: "Inlay core",
				material: "métal",
				panier: "2",
				limitCents: "150,00",
				feeCents: "150,00",
				deviceCents: "60,00",
				base: "90,00",
				amoCents: "54,00",
				restCents: "96,00",
			}),
			line({
				treatment: "2",
				tooth: "36",
				code: "HN",
				nature: "Acte hors nomenclature (exemple)",
				panier: "3",
				limitCents: "Aucun",
				feeCents: "80,00",
				base: "NR",
				amoCents: "0,00",
				restCents: "80,00",
			}),
		],
	};
}
