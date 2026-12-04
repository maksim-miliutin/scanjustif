import type { Outcome } from "./status.ts";

/** What the head of a result needs of a check: its outcome, its question and where it is. */
export type Asked = { status: Outcome; question: string | null; context: string };

/** The first line of a result: how many questions there are, said as a sentence. */
export function verdictLine(asked: number, unchecked: number): string
{
	if (asked > 0)
	{
		return asked === 1 ? "Une question à poser" : `${asked} questions à poser`;
	}

	return unchecked > 0 ? "Rien à demander pour l’instant" : "Rien à demander";
}

const TALLY: Record<Outcome, (count: number) => string> = {
	"needs-review": (count) => `${count} à demander`,
	incomplete: (count) => `${count} non vérifié${count > 1 ? "s" : ""}`,
	consistent: (count) => `${count} cohérent${count > 1 ? "s" : ""}`,
};

/** The count of one outcome, as the head of a result shows it. */
export function tallyOf(status: Outcome, count: number): string
{
	return TALLY[status](count);
}

/** The questions of a result, one per line, each with the line or the part it is about. */
export function questionsText(checks: readonly Asked[]): string
{
	return checks
		.filter((check) => check.status === "needs-review" && check.question !== null)
		.map((check, index) => `${index + 1}. ${check.context} : ${check.question}`)
		.join("\n");
}

/** The answer in one line and a quieter second one, for the bar of a phone. */
export function barOf(checks: readonly { status: Outcome }[], started: boolean): { summary: string; detail: string; asking: boolean }
{
	if (!started)
	{
		return { summary: "Commencez la saisie", detail: "Le résultat se met à jour pendant la saisie.", asking: false };
	}

	const count = (status: Outcome) => checks.filter((check) => check.status === status).length;
	const asked = count("needs-review");
	const others = (["incomplete", "consistent"] as const).filter((status) => count(status) > 0).map((status) => tallyOf(status, count(status)));

	return { summary: verdictLine(asked, count("incomplete")), detail: others.join(", "), asking: asked > 0 };
}
