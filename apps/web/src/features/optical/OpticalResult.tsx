import { useEffect, useRef } from "react";

import { formatIsoDate, localDay } from "../../domain/documents/dates.ts";
import { checkOpticalQuote, type OpticalCheck } from "../../domain/optical/check.ts";
import { OPTICAL_LIMITS_CHECKED_ON } from "../../domain/optical/limits.ts";
import type { OpticalQuote } from "../../domain/optical/types.ts";
import { useQuestionCopy } from "../form/CheckItem.tsx";
import { CheckGroup, Verdict } from "../form/Verdict.tsx";
import { checkTitle, describeCheck, questionFor } from "./text.ts";

/** The quote as a whole, then the lines and totals of the 100 % santé offer. */
const GROUPS: readonly { title: string; holds: (check: OpticalCheck) => boolean }[] = [
	{ title: "Devis", holds: (check) => check.ruleId === "O1" || check.ruleId === "O2" },
	{ title: "Offre 100 % santé", holds: (check) => check.ruleId !== "O1" && check.ruleId !== "O2" },
];

export function OpticalResult({ quote }: { quote: OpticalQuote })
{
	const heading = useRef<HTMLHeadingElement>(null);
	const { copy, copyQuestion } = useQuestionCopy();
	useEffect(() =>
	{
		heading.current?.focus();
	}, [quote]);

	const checks = checkOpticalQuote(quote, localDay(new Date()));
	const key = (check: OpticalCheck) => `${check.ruleId}-${check.item ?? "quote"}`;

	return (
		<section className="result checks" aria-labelledby="optical-result-title">
			<h2 id="optical-result-title" ref={heading} tabIndex={-1}>
				Points à vérifier
			</h2>
			<Verdict
				checks={checks.map((check) => ({ status: check.status, question: questionFor(check), context: checkTitle(check) }))}
				who="à votre opticien, avant de commander."
			/>
			{GROUPS.filter((group) => checks.some(group.holds)).map((group) => (
				<CheckGroup
					key={group.title}
					title={group.title}
					items={checks.filter(group.holds).map((check) => ({
						copyKey: key(check),
						status: check.status,
						title: checkTitle(check),
						text: describeCheck(check),
						question: questionFor(check),
						copy,
						onCopy: (copied: string, question: string) => void copyQuestion(copied, question),
					}))}
				/>
			))}
			<p className="hint">
				Ces contrôles comparent les valeurs que vous avez saisies à celles de l’offre 100 % santé. Ils ne jugent pas
				l’équipement : en cas de doute, demandez à votre opticien. Prix limites vérifiés le{" "}
				{formatIsoDate(OPTICAL_LIMITS_CHECKED_ON)}.
			</p>
		</section>
	);
}
