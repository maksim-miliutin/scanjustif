import { formatIsoDate } from "../../domain/documents/dates.ts";
import type { HearingCheck } from "../../domain/hearing/check.ts";
import { HEARING_LIMITS_CHECKED_ON } from "../../domain/hearing/limits.ts";
import { SecondOpinion } from "../care/SecondOpinion.tsx";
import { useQuestionCopy } from "../form/CheckItem.tsx";
import { CheckGroup, Verdict } from "../form/Verdict.tsx";
import { checkContext, checkTitle, describeCheck, ITEM_TITLES, questionFor } from "./text.ts";

/** The quote as a whole, then each ear, then the totals of the 100 % santé offer. */
const GROUPS: readonly { title: string; holds: (check: HearingCheck) => boolean }[] = [
	{ title: "Devis", holds: (check) => check.ruleId === "A1" || check.ruleId === "A2" || check.ruleId === "A3" },
	{ title: ITEM_TITLES.right, holds: (check) => check.item === "right" },
	{ title: ITEM_TITLES.left, holds: (check) => check.item === "left" },
	{ title: "Totaux", holds: (check) => check.ruleId === "A6" || check.ruleId === "A7" },
];

type Props = {
	checks: readonly HearingCheck[];
	/** Told when the person follows the link to the care list, so that the list opens on the audiologists. */
	onFindAudiologist: () => void;
};

/** The answer for a hearing aid quote as it is typed: its heading is the workspace's. */
export function HearingResult({ checks, onFindAudiologist }: Props)
{
	const { copy, copyQuestion } = useQuestionCopy();
	const key = (check: HearingCheck) => `${check.ruleId}-${check.item ?? "quote"}`;

	return (
		<div className="result checks">
			<Verdict
				checks={checks.map((check) => ({ status: check.status, question: questionFor(check), context: checkContext(check) }))}
				who="à votre audioprothésiste, avant de vous engager."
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
			<SecondOpinion kind="audiologist" checks={checks} onFind={onFindAudiologist} />
			<p className="hint">
				Ces contrôles comparent les valeurs que vous avez saisies à celles de l’offre 100 % santé. Ils ne jugent pas
				l’appareil : en cas de doute, demandez à votre audioprothésiste. Prix limites vérifiés le{" "}
				{formatIsoDate(HEARING_LIMITS_CHECKED_ON)}.
			</p>
		</div>
	);
}
