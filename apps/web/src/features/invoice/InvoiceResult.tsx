import { formatIsoDate } from "../../domain/documents/dates.ts";
import type { InvoiceCheck } from "../../domain/invoice/check.ts";
import { INVOICE_RATES_CHECKED_ON } from "../../domain/invoice/rates.ts";
import type { Invoice } from "../../domain/invoice/types.ts";
import { useQuestionCopy } from "../form/CheckItem.tsx";
import { CheckGroup, Verdict } from "../form/Verdict.tsx";
import { describeCheck, groupTitle, INVOICE_RULE_TITLES, questionFor, uncheckedNotice } from "./text.ts";

/** The answer for an invoice as it is typed: its heading is the workspace's. */
export function InvoiceResult({ invoice, checks }: { invoice: Invoice; checks: readonly InvoiceCheck[] })
{
	const { copy, copyQuestion } = useQuestionCopy();
	// Where a question is, without any value typed, so that copying all of them copies no amount or label.
	const context = (check: InvoiceCheck) =>
		`${check.line === null ? "Facture" : `Ligne ${check.line}`}, ${INVOICE_RULE_TITLES[check.ruleId].toLowerCase()}`;
	const checked = new Set(checks.map((check) => check.line));
	const groups = [null, ...invoice.lines.filter((line) => checked.has(line.number)).map((line) => line.number)];
	const unchecked = uncheckedNotice(invoice.lines.length - (groups.length - 1));

	return (
		<div className="result checks">
			<Verdict
				checks={checks.map((check) => ({ status: check.status, question: questionFor(check), context: context(check) }))}
				who="avant de payer."
			/>
			{groups.map((line) => (
				<CheckGroup
					key={line ?? "invoice"}
					title={groupTitle(line, invoice)}
					items={checks
						.filter((check) => check.line === line)
						.map((check) => ({
							copyKey: `${check.ruleId}-${line}`,
							status: check.status,
							title: INVOICE_RULE_TITLES[check.ruleId],
							text: describeCheck(check),
							question: questionFor(check),
							copy,
							onCopy: (key: string, question: string) => void copyQuestion(key, question),
						}))}
				/>
			))}
			{unchecked !== null && <p>{unchecked}</p>}
			<p className="hint">
				Ces contrôles comparent les valeurs que vous avez saisies. Ils ne disent pas si une somme est due&nbsp;: en cas
				de doute, demandez au professionnel ou à l’établissement. Montants officiels vérifiés le{" "}
				{formatIsoDate(INVOICE_RATES_CHECKED_ON)}.
			</p>
		</div>
	);
}
