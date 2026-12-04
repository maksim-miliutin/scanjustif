import { useState } from "react";

import { STATUS_LABELS, type Outcome } from "./status.ts";

type Copy = { key: string; done: boolean };

/** Which question was copied last, and whether the clipboard took it. */
export function useQuestionCopy()
{
	const [copy, setCopy] = useState<Copy | null>(null);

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

	return { copy, copyQuestion };
}

type Props = {
	/** Tells the copied question apart from the others of the result. */
	copyKey: string;
	status: Outcome;
	title: string;
	text: string;
	question: string | null;
	copy: Copy | null;
	onCopy: (key: string, question: string) => void;
};

/** One check of a result: its outcome, what was found and, if any, the question to copy. */
export function CheckItem({ copyKey, status, title, text, question, copy, onCopy }: Props)
{
	return (
		<li className={status}>
			<p>
				<span className="badge">{STATUS_LABELS[status]}</span> <strong>{title}</strong>
			</p>
			<p>{text}</p>
			{question !== null && (
				<>
					<p className="question">
						<mark>«&nbsp;{question}&nbsp;»</mark>
					</p>
					<button type="button" onClick={() => onCopy(copyKey, question)}>
						Copier la question
					</button>
					<span role="status">
						{copy?.key === copyKey && (copy.done ? " Question copiée." : " Copie impossible : sélectionnez le texte.")}
					</span>
				</>
			)}
		</li>
	);
}
