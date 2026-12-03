import { useEffect, useRef } from "react";

import { formatIsoDate } from "../../domain/documents/dates.ts";
import { checkInvoice, type InvoiceCheck } from "../../domain/invoice/check.ts";
import { INVOICE_RATES_CHECKED_ON } from "../../domain/invoice/rates.ts";
import type { Invoice } from "../../domain/invoice/types.ts";
import { CheckItem, useQuestionCopy } from "../form/CheckItem.tsx";
import { STATUS_LABELS, STATUS_ORDER } from "../form/status.ts";
import { describeCheck, groupTitle, INVOICE_RULE_TITLES, questionFor, uncheckedNotice } from "./text.ts";

export function InvoiceResult({ invoice }: { invoice: Invoice })
{
	const heading = useRef<HTMLHeadingElement>(null);
	const { copy, copyQuestion } = useQuestionCopy();
	useEffect(() =>
	{
		heading.current?.focus();
	}, [invoice]);

	const checks = checkInvoice(invoice);
	const count = (status: InvoiceCheck["status"]) => checks.filter((check) => check.status === status).length;
	const checked = new Set(checks.map((check) => check.line));
	const groups = [null, ...invoice.lines.filter((line) => checked.has(line.number)).map((line) => line.number)];
	const unchecked = uncheckedNotice(invoice.lines.length - (groups.length - 1));

	return (
		<section className="result checks" aria-labelledby="invoice-result-title">
			<h2 id="invoice-result-title" ref={heading} tabIndex={-1}>
				Points à vérifier
			</h2>
			<p>
				{STATUS_ORDER.map((status) => `${STATUS_LABELS[status]} : ${count(status)}`).join(" · ")}
			</p>
			{groups.map((line) => (
				<section key={line ?? "invoice"}>
					<h3>{groupTitle(line, invoice)}</h3>
					<ul>
						{checks
							.filter((check) => check.line === line)
							.map((check) => (
								<CheckItem
									key={`${check.ruleId}-${line}`}
									copyKey={`${check.ruleId}-${line}`}
									status={check.status}
									title={INVOICE_RULE_TITLES[check.ruleId]}
									text={describeCheck(check)}
									question={questionFor(check)}
									copy={copy}
									onCopy={(key, question) => void copyQuestion(key, question)}
								/>
							))}
					</ul>
				</section>
			))}
			{unchecked !== null && <p>{unchecked}</p>}
			<p className="hint">
				Ces contrôles comparent les valeurs que vous avez saisies. Ils ne disent pas si une somme est due&nbsp;: en cas
				de doute, demandez au professionnel ou à l’établissement. Montants officiels vérifiés le{" "}
				{formatIsoDate(INVOICE_RATES_CHECKED_ON)}.
			</p>
		</section>
	);
}
