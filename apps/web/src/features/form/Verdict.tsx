import { useState } from "react";

import { CheckItem } from "./CheckItem.tsx";
import { questionsText, tallyOf, verdictLine, type Asked } from "./questions.ts";
import { STATUS_ORDER, type Outcome } from "./status.ts";

type Props = {
	checks: readonly Asked[];
	/** Who the questions go to, and when: "à votre opticien avant de commander". */
	who: string;
};

/** The head of a result: the number of questions, the count of each outcome, and all the questions to copy at once. */
export function Verdict({ checks, who }: Props)
{
	const [copied, setCopied] = useState<boolean | null>(null);
	const count = (status: Outcome) => checks.filter((check) => check.status === status).length;
	const asked = count("needs-review");
	const unchecked = count("incomplete");

	async function copyAll()
	{
		try
		{
			await navigator.clipboard.writeText(questionsText(checks));
			setCopied(true);
		}
		catch
		{
			setCopied(false);
		}
	}

	return (
		<div className={asked > 0 ? "verdict asking" : "verdict"}>
			<p className="verdict-line">
				{verdictLine(asked, unchecked)}
				<span>
					{asked > 0
						? who
						: unchecked > 0
							? "Certains points n’ont pas pu être vérifiés : voir ci-dessous."
							: "Les valeurs saisies concordent."}
				</span>
			</p>
			<p className="tally">
				{STATUS_ORDER.map((status) => (
					<span key={status} className={status}>
						{tallyOf(status, count(status))}
					</span>
				))}
			</p>
			{asked > 0 && (
				<p>
					<button type="button" onClick={() => void copyAll()}>
						Copier les questions
					</button>
					<span role="status">
						{copied === null ? "" : copied ? " Questions copiées." : " Copie impossible : sélectionnez le texte."}
					</span>
				</p>
			)}
		</div>
	);
}

type GroupItem = Parameters<typeof CheckItem>[0] & { status: Outcome };

/** One part of a result: what to ask and what is missing first, then the agreeing checks, folded. */
export function CheckGroup({ title, items }: { title: string; items: readonly GroupItem[] })
{
	const rank = (item: GroupItem) => STATUS_ORDER.indexOf(item.status);
	const open = items.filter((item) => item.status !== "consistent").sort((first, second) => rank(first) - rank(second));
	const agreed = items.filter((item) => item.status === "consistent");

	return (
		<section>
			<h3>{title}</h3>
			{open.length > 0 && (
				<ul>
					{open.map((item) => <CheckItem key={item.copyKey} {...item} />)}
				</ul>
			)}
			{agreed.length > 0 && (
				<details className="agreed">
					<summary>{agreed.length === 1 ? "1 point cohérent" : `${agreed.length} points cohérents`}</summary>
					<ul>
						{agreed.map((item) => <CheckItem key={item.copyKey} {...item} />)}
					</ul>
				</details>
			)}
		</section>
	);
}
