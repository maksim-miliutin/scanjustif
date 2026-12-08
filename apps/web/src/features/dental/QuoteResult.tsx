import type { QuoteCheck } from "../../domain/dental/check.ts";
import { BASES_CHECKED_ON } from "../../domain/dental/bases.ts";
import { LIMITS_CHECKED_ON } from "../../domain/dental/limits.ts";
import type { DentalQuote } from "../../domain/dental/types.ts";
import { formatIsoDate } from "../../domain/documents/dates.ts";
import { SecondOpinion } from "../care/SecondOpinion.tsx";
import { useQuestionCopy } from "../form/CheckItem.tsx";
import { CheckGroup, Verdict } from "../form/Verdict.tsx";
import { describeCheck, groupTitle, questionFor, RULE_TITLES } from "./text.ts";

type Props = {
	quote: DentalQuote;
	checks: readonly QuoteCheck[];
	/** Told when the person follows the link to the care list, so that the list opens on the dentists. */
	onFindDentist: () => void;
};

/** The answer for a dental quote as it is typed: its heading is the workspace's. */
export function QuoteResult({ quote, checks, onFindDentist }: Props)
{
	const { copy, copyQuestion } = useQuestionCopy();
	// Where a question is, without any value typed, so that copying all of them copies no code or amount.
	const context = (check: QuoteCheck) => `${check.line === null ? "Devis" : `Ligne ${check.line}`}, ${RULE_TITLES[check.ruleId].toLowerCase()}`;
	const groups = [null, ...quote.lines.map((line) => line.number)];

	return (
		<div className="result checks">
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
			<SecondOpinion kind="dentist" checks={checks} onFind={onFindDentist} />
			<p className="hint">
				Ces contrôles comparent les valeurs que vous avez saisies. Ils ne jugent ni les soins ni le dentiste&nbsp;:
				en cas de doute, parlez-en avec lui. Liste des honoraires limites vérifiée le{" "}
				{formatIsoDate(LIMITS_CHECKED_ON)}, bases de remboursement le {formatIsoDate(BASES_CHECKED_ON)}.
			</p>
		</div>
	);
}
