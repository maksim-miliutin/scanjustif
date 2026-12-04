import { useEffect, useRef } from "react";

import { formatIsoDate, localDay } from "../../domain/documents/dates.ts";
import { checkOpticalQuote, type OpticalCheck } from "../../domain/optical/check.ts";
import { OPTICAL_LIMITS_CHECKED_ON } from "../../domain/optical/limits.ts";
import type { OpticalQuote } from "../../domain/optical/types.ts";
import { CheckItem, useQuestionCopy } from "../form/CheckItem.tsx";
import { STATUS_LABELS, STATUS_ORDER } from "../form/status.ts";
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
	const count = (status: OpticalCheck["status"]) => checks.filter((check) => check.status === status).length;
	const key = (check: OpticalCheck) => `${check.ruleId}-${check.item ?? "quote"}`;

	return (
		<section className="result checks" aria-labelledby="optical-result-title">
			<h2 id="optical-result-title" ref={heading} tabIndex={-1}>
				Points à vérifier
			</h2>
			<p>
				{STATUS_ORDER.map((status) => `${STATUS_LABELS[status]} : ${count(status)}`).join(" · ")}
			</p>
			{GROUPS.filter((group) => checks.some(group.holds)).map((group) => (
				<section key={group.title}>
					<h3>{group.title}</h3>
					<ul>
						{checks.filter(group.holds).map((check) => (
							<CheckItem
								key={key(check)}
								copyKey={key(check)}
								status={check.status}
								title={checkTitle(check)}
								text={describeCheck(check)}
								question={questionFor(check)}
								copy={copy}
								onCopy={(copied, question) => void copyQuestion(copied, question)}
							/>
						))}
					</ul>
				</section>
			))}
			<p className="hint">
				Ces contrôles comparent les valeurs que vous avez saisies à celles de l’offre 100 % santé. Ils ne jugent pas
				l’équipement : en cas de doute, demandez à votre opticien. Prix limites vérifiés le{" "}
				{formatIsoDate(OPTICAL_LIMITS_CHECKED_ON)}.
			</p>
		</section>
	);
}
