import { useMemo, useState } from "react";

import { localDay } from "../../domain/documents/dates.ts";
import { typedAny } from "../../domain/documents/entry.ts";
import { checkHearingQuote } from "../../domain/hearing/check.ts";
import { confirmHearingQuote, emptyHearingEntry, type HearingEntry } from "../../domain/hearing/review.ts";
import { exampleHearingQuote } from "../../examples/hearing.ts";
import { barOf } from "../form/questions.ts";
import { useLeftFields } from "../form/useLeftFields.ts";
import { Unreadable, Waiting } from "../form/Waiting.tsx";
import { Workspace } from "../form/Workspace.tsx";
import { HearingFields } from "./HearingFields.tsx";
import { HearingResult } from "./HearingResult.tsx";
import { askedFields, hearingFieldId } from "./marks.ts";

function controls(entry: HearingEntry)
{
	return [...Object.values(entry.document), ...Object.values(entry.right), ...Object.values(entry.left)];
}

type Props = {
	/** Told when the person follows the link to the care list, so that the list opens on the audiologists. */
	onFindAudiologist: () => void;
};

export function HearingPage({ onFindAudiologist }: Props)
{
	const [entry, setEntry] = useState(emptyHearingEntry);
	const [fictitious, setFictitious] = useState(false);
	const fields = useLeftFields();

	// The answer follows the form: computed again at each change, from the values as they are.
	const confirmation = useMemo(() => confirmHearingQuote(entry), [entry]);
	const today = localDay(new Date());
	const checks = useMemo(() => checkHearingQuote(confirmation.quote, today), [confirmation, today]);
	const started = typedAny(controls(entry));
	const asked = useMemo(() => (started ? askedFields(checks) : new Set<string>()), [started, checks]);
	const unreadable = confirmation.invalid.filter((problem) => fields.shows(hearingFieldId(problem.ear, problem.name)));

	function clear()
	{
		setEntry(emptyHearingEntry());
		setFictitious(false);
		fields.reset();
	}

	return (
		<div className="hearing">
			<Workspace
				{...barOf(checks, started)}
				answer={
					started ? (
						<>
							<Unreadable count={unreadable.length} />
							<HearingResult checks={checks} onFindAudiologist={onFindAudiologist} />
						</>
					) : (
						<Waiting />
					)
				}
			>
				<form noValidate onSubmit={(event) => event.preventDefault()}>
					<h2 className="title">Devis d’aides auditives</h2>
					<p>
						Recopiez la partie « Offre 100 % santé » du devis de votre audioprothésiste : le résultat se met à jour pendant
						la saisie. Rien n’est envoyé ni enregistré.
					</p>
					{fictitious && (
						<p>
							<strong className="badge">Fictif</strong> Devis inventé pour la démonstration.
						</p>
					)}
					{!started && (
						<div className="actions">
							<button
								type="button"
								onClick={() =>
								{
									setEntry(exampleHearingQuote());
									setFictitious(true);
									fields.showAll();
								}}
							>
								Remplir avec un exemple
							</button>
						</div>
					)}
					<HearingFields entry={entry} invalid={unreadable} onChange={setEntry} onLeave={fields.leave} asked={asked} />
					<div className="actions">
						<button type="button" onClick={clear}>
							Effacer ce devis
						</button>
					</div>
				</form>
			</Workspace>
		</div>
	);
}
