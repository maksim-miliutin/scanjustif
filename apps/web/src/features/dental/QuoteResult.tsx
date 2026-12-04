import { useEffect, useRef } from "react";

import { checkQuote, type QuoteCheck } from "../../domain/dental/check.ts";
import { BASES_CHECKED_ON } from "../../domain/dental/bases.ts";
import { LIMITS_CHECKED_ON } from "../../domain/dental/limits.ts";
import type { DentalQuote } from "../../domain/dental/types.ts";
import { formatIsoDate, localDay } from "../../domain/documents/dates.ts";
import { useQuestionCopy } from "../form/CheckItem.tsx";
import { CheckGroup, Verdict } from "../form/Verdict.tsx";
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
	// Where a question is, without any value typed, so that copying all of them copies no code or amount.
	const context = (check: QuoteCheck) => `${check.line === null ? "Devis" : `Ligne ${check.line}`}, ${RULE_TITLES[check.ruleId].toLowerCase()}`;
	const groups = [null, ...quote.lines.map((line) => line.number)];

	return (
		<section className="result checks" aria-labelledby="dental-result-title">
			<h2 id="dental-result-title" ref={heading} tabIndex={-1}>
				Points à vérifier
			</h2>
			<Verdict
				checks={checks.map((check) => ({ status: check.status, question: questionFor(check), context: context(check) }))}
				who="à votre dentiste, avant de signer."
			/>
			{groups.map((line) => (
				<CheckGroup
					key={line ?? "quote"}
					title={groupTitle(line, quote)}
					items={checks
						.filter((check) => check.line === line)
						.map((check) => ({
							copyKey: `${check.ruleId}-${line}`,
							status: check.status,
							title: RULE_TITLES[check.ruleId],
							text: describeCheck(check),
							question: questionFor(check),
							copy,
							onCopy: (key: string, question: string) => void copyQuestion(key, question),
						}))}
				/>
			))}
			<p className="hint">
				Ces contrôles comparent les valeurs que vous avez saisies. Ils ne jugent ni les soins ni le dentiste&nbsp;:
				en cas de doute, parlez-en avec lui. Liste des honoraires limites vérifiée le{" "}
				{formatIsoDate(LIMITS_CHECKED_ON)}, bases de remboursement le {formatIsoDate(BASES_CHECKED_ON)}.
			</p>
		</section>
	);
}
