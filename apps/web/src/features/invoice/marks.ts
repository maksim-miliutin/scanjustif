import type { InvoiceCheck } from "../../domain/invoice/check.ts";
import type { DocumentFieldName, LineFieldName } from "../../domain/invoice/types.ts";

export const invoiceFieldId = (line: number | null, name: LineFieldName | DocumentFieldName) =>
	line === null ? `invoice-${name}` : `invoice-${line}-${name}`;

/** The field each question is about: the amount of its line, or the total. */
export function askedFields(checks: readonly InvoiceCheck[]): ReadonlySet<string>
{
	return new Set(
		checks
			.filter((check) => check.status === "needs-review")
			.map((check) => (check.line === null ? invoiceFieldId(null, "totalCents") : invoiceFieldId(check.line, "amountCents"))),
	);
}
