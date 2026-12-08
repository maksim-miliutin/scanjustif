import type { CheckStatus } from "../../domain/documents/types.ts";
import { choiceOf } from "../choice/documents.ts";
import { offersSecondOpinion, SECOND_OPINION } from "./text.ts";

type Props = {
	/** Which professional the quote is about. */
	kind: keyof typeof SECOND_OPINION.links;
	checks: readonly { status: CheckStatus }[];
	/** Told when the person follows the link, so that the care list opens on this profession. */
	onFind: () => void;
};

/** Under the answer of a quote that asks something: a link to the care list, on the profession of the quote. */
export function SecondOpinion({ kind, checks, onFind }: Props)
{
	if (!offersSecondOpinion(checks))
	{
		return null;
	}

	return (
		<section className="elsewhere">
			<h3>{SECOND_OPINION.title}</h3>
			<p>
				<a href={choiceOf("care").hash} onClick={onFind}>
					{SECOND_OPINION.links[kind]}
				</a>
			</p>
			<p className="hint">{SECOND_OPINION.note}</p>
		</section>
	);
}
