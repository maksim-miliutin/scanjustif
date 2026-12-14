import type { CheckStatus } from "../../domain/documents/types.ts";
import { addressOf } from "../choice/documents.ts";
import { isPlainClick } from "../choice/click.ts";
import { offersSecondOpinion, SECOND_OPINION } from "./text.ts";

type Props = {
	/** Which professional the quote is about. */
	kind: keyof typeof SECOND_OPINION.links;
	checks: readonly { status: CheckStatus }[];
	/** Opens the care list on this profession, without loading the page. */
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
				<a
					href={addressOf("care", import.meta.env.BASE_URL)}
					onClick={(event) =>
					{
						if (isPlainClick(event))
						{
							event.preventDefault();
							onFind();
						}
					}}
				>
					{SECOND_OPINION.links[kind]}
				</a>
			</p>
			<p className="hint">{SECOND_OPINION.note}</p>
		</section>
	);
}
