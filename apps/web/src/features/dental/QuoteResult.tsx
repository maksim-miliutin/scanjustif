import { useEffect, useRef } from "react";

import { checkQuote, type QuoteCheck } from "../../domain/dental/check.ts";
import { BASES_CHECKED_ON } from "../../domain/dental/bases.ts";
import { LIMITS_CHECKED_ON } from "../../domain/dental/limits.ts";
import type { DentalQuote } from "../../domain/dental/types.ts";
import { formatIsoDate, localDay } from "../../domain/documents/dates.ts";
import { CheckItem, useQuestionCopy } from "../form/CheckItem.tsx";
import { STATUS_LABELS, STATUS_ORDER } from "../form/status.ts";
import { describeCheck, groupTitle, questionFor, RULE_TITLES } from "./text.ts";

export function QuoteResult({ quote }: { quote: DentalQuote })
{
	const heading = useRef<HTMLHeadingElement>(null);
	const { copy, copyQuestion } = useQuestionCopy();
	useEffect(() =>
	{
		heading.current?.focus();
	}, [quote]);

	const checks = checkQuote(quote, localDay(new Date()));
	const count = (status: QuoteCheck["status"]) => checks.filter((check) => check.status === status).length;
	const groups = [null, ...quote.lines.map((line) => line.number)];

	return (
		<section className="result checks" aria-labelledby="dental-result-title">
			<h2 id="dental-result-title" ref={heading} tabIndex={-1}>
				Points à vérifier
			</h2>
			<p>
				{STATUS_ORDER.map((status) => `${STATUS_LABELS[status]} : ${count(status)}`).join(" · ")}
			</p>
			{groups.map((line) => (
				<section key={line ?? "quote"}>
					<h3>{groupTitle(line, quote)}</h3>
					<ul>
						{checks
							.filter((check) => check.line === line)
							.sort((first, second) => STATUS_ORDER.indexOf(first.status) - STATUS_ORDER.indexOf(second.status))
							.map((check) => (
								<CheckItem
									key={`${check.ruleId}-${line}`}
									copyKey={`${check.ruleId}-${line}`}
									status={check.status}
									title={RULE_TITLES[check.ruleId]}
									text={describeCheck(check)}
									question={questionFor(check)}
									copy={copy}
									onCopy={(key, question) => void copyQuestion(key, question)}
								/>
							))}
					</ul>
				</section>
			))}
			<p className="hint">
				Ces contrôles comparent les valeurs que vous avez saisies. Ils ne jugent ni les soins ni le dentiste&nbsp;:
				en cas de doute, parlez-en avec lui. Liste des honoraires limites vérifiée le{" "}
				{formatIsoDate(LIMITS_CHECKED_ON)}, bases de remboursement le {formatIsoDate(BASES_CHECKED_ON)}.
			</p>
		</section>
	);
}
