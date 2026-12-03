import { useEffect, useRef, useState } from "react";

import { checkQuote, type QuoteCheck } from "../../domain/dental/check.ts";
import { BASES_CHECKED_ON } from "../../domain/dental/bases.ts";
import { LIMITS_CHECKED_ON } from "../../domain/dental/limits.ts";
import type { DentalQuote } from "../../domain/dental/types.ts";
import { formatIsoDate, localDay } from "../../domain/documents/dates.ts";
import { describeCheck, groupTitle, questionFor, RULE_TITLES, STATUS_LABELS } from "./text.ts";

/** What to ask comes first. */
const ORDER: readonly QuoteCheck["status"][] = ["needs-review", "incomplete", "consistent"];

type Copy = { key: string; done: boolean };

export function QuoteResult({ quote }: { quote: DentalQuote })
{
	const heading = useRef<HTMLHeadingElement>(null);
	const [copy, setCopy] = useState<Copy | null>(null);
	useEffect(() =>
	{
		heading.current?.focus();
	}, [quote]);

	const checks = checkQuote(quote, localDay(new Date()));
	const count = (status: QuoteCheck["status"]) => checks.filter((check) => check.status === status).length;
	const groups = [null, ...quote.lines.map((line) => line.number)];

	async function copyQuestion(key: string, question: string)
	{
		try
		{
			await navigator.clipboard.writeText(question);
			setCopy({ key, done: true });
		}
		catch
		{
			setCopy({ key, done: false });
		}
	}

	return (
		<section className="result checks" aria-labelledby="dental-result-title">
			<h2 id="dental-result-title" ref={heading} tabIndex={-1}>
				Points à vérifier
			</h2>
			<p>
				{ORDER.map((status) => `${STATUS_LABELS[status]} : ${count(status)}`).join(" · ")}
			</p>
			{groups.map((line) => (
				<section key={line ?? "quote"}>
					<h3>{groupTitle(line, quote)}</h3>
					<ul>
						{checks
							.filter((check) => check.line === line)
							.sort((first, second) => ORDER.indexOf(first.status) - ORDER.indexOf(second.status))
							.map((check) =>
							{
								const key = `${check.ruleId}-${line}`;
								const question = questionFor(check);

								return (
									<li key={key} className={check.status}>
										<p>
											<span className="badge">{STATUS_LABELS[check.status]}</span>{" "}
											<strong>{RULE_TITLES[check.ruleId]}</strong>
										</p>
										<p>{describeCheck(check)}</p>
										{question !== null && (
											<>
												<p className="question">« {question} »</p>
												<button type="button" onClick={() => void copyQuestion(key, question)}>
													Copier la question
												</button>
												<span role="status">
													{copy?.key === key && (copy.done ? " Question copiée." : " Copie impossible : sélectionnez le texte.")}
												</span>
											</>
										)}
									</li>
								);
							})}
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
