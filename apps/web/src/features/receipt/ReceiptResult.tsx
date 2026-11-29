import { useEffect, useRef } from "react";

import type { Field } from "../../domain/documents/types.ts";
import { checkReceipt } from "../../domain/receipts/check.ts";
import { DEFAULT_CURRENCY, fieldOrigin } from "../../domain/receipts/review.ts";
import type { ReceiptDraft, ReceiptFieldName } from "../../domain/receipts/types.ts";
import { describeCheck, displayValue, FIELD_LABELS, ORIGIN_LABELS } from "./text.ts";

type Props = {
	draft: ReceiptDraft;
	receipt: ReceiptDraft;
};

export function ReceiptResult({ draft, receipt }: Props)
{
	const heading = useRef<HTMLHeadingElement>(null);
	useEffect(() =>
	{
		heading.current?.focus();
	}, [receipt]);

	const currency = receipt.currency.status === "confirmed" ? receipt.currency.value : null;
	const checks = checkReceipt(receipt);
	const names = Object.keys(FIELD_LABELS) as ReceiptFieldName[];

	return (
		<section className="result" aria-labelledby="result-title">
			<h2 id="result-title" ref={heading} tabIndex={-1}>
				Résultat
			</h2>
			{checks.length === 0 ? (
				<p>Aucune comparaison possible avec les champs confirmés.</p>
			) : (
				<ul>
					{checks.map((check) => (
						<li key={check.ruleId} className={check.status}>
							{describeCheck(check, currency)}
						</li>
					))}
				</ul>
			)}
			<dl>
				{names.map((name) =>
				{
					const before: Field<string | number> = draft[name];
					const after: Field<string | number> = receipt[name];
					if (after.status !== "confirmed")
					{
						return null;
					}

					const preset = name === "currency" ? DEFAULT_CURRENCY : undefined;

					return (
						<div key={name}>
							<dt>{FIELD_LABELS[name]}</dt>
							<dd>
								{displayValue(name, after.value, currency)}
								<span className="origin">{ORIGIN_LABELS[fieldOrigin(before, after, preset)]}</span>
							</dd>
						</div>
					);
				})}
			</dl>
		</section>
	);
}
