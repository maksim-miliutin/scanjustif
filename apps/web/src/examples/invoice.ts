import type { Entry } from "../domain/documents/entry.ts";
import { emptyInvoiceEntry, type InvoiceEntry } from "../domain/invoice/review.ts";

const typed = (text: string): Entry => ({ text, absent: false });

const line = (label: string, amount: string) => ({ label: typed(label), amountCents: typed(amount) });

/** An invented stay of four days. The screen labels it "Fictif". */
export function exampleInvoice(): InvoiceEntry
{
	return {
		document: {
			...emptyInvoiceEntry().document,
			admission: typed("2026-11-02"),
			discharge: typed("2026-11-05"),
			psychiatry: typed("no"),
			totalCents: typed("585,00"),
		},
		lines: [
			// Five days for a stay of four.
			line("Forfait journalier", "115,00"),
			line("Participation forfaitaire actes lourds", "32,00"),
			line("Chambre particulière", "255,00"),
			line("Télévision", "18,00"),
			line("Frais de dossier", "15,00"),
			line("Dépassement d’honoraires (exemple)", "150,00"),
		],
	};
}
