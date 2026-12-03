import { confirmInvoice, emptyInvoiceEntry, emptyInvoiceLine } from "../../src/domain/invoice/review.ts";
import type { DocumentFieldName, Invoice, LineFieldName } from "../../src/domain/invoice/types.ts";

export type InvoiceLineValues = Partial<Record<LineFieldName, string>>;

export type InvoiceValues = Partial<Record<DocumentFieldName, string>>;

/** An invoice built through the form, as the screen builds it. */
export function invoiceFrom(document: InvoiceValues, ...lines: InvoiceLineValues[]): Invoice
{
	const form = emptyInvoiceEntry();
	for (const [name, text] of Object.entries(document))
	{
		form.document[name as DocumentFieldName] = { text, absent: false };
	}

	const filled = lines.map((values) =>
	{
		const line = emptyInvoiceLine();
		for (const [name, text] of Object.entries(values))
		{
			line[name as LineFieldName] = { text, absent: false };
		}

		return line;
	});

	const { invoice, invalid } = confirmInvoice({ ...form, lines: filled });
	if (invalid.length > 0)
	{
		throw new Error(`Unreadable test values: ${invalid.map((each) => each.name).join(", ")}`);
	}

	return invoice;
}

/** An invented stay of four days in November 2026, outside psychiatry. */
export const STAY: InvoiceValues = { admission: "2026-11-02", discharge: "2026-11-05", psychiatry: "no" };
