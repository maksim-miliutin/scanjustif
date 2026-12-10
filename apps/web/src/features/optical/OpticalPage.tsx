import { useMemo, useState } from "react";

import { localDay } from "../../domain/documents/dates.ts";
import { typedAny } from "../../domain/documents/entry.ts";
import { checkOpticalQuote } from "../../domain/optical/check.ts";
import { confirmOpticalQuote, emptyOpticalEntry, type OpticalEntry } from "../../domain/optical/review.ts";
import { exampleOpticalQuote } from "../../examples/optical.ts";
import { barOf } from "../form/questions.ts";
import { useLeftFields } from "../form/useLeftFields.ts";
import { Unreadable, Waiting } from "../form/Waiting.tsx";
import { Workspace } from "../form/Workspace.tsx";
import { askedFields, opticalFieldId } from "./marks.ts";
import { OpticalFields } from "./OpticalFields.tsx";
import { OpticalResult } from "./OpticalResult.tsx";

function controls(entry: OpticalEntry)
{
	return [...Object.values(entry.document), ...Object.values(entry.right), ...Object.values(entry.left)];
}

type Props = {
	/** Told when the person follows the link to the care list, so that the list opens on the opticians. */
	onFindOptician: () => void;
};

export function OpticalPage({ onFindOptician }: Props)
{
	const [entry, setEntry] = useState(emptyOpticalEntry);
	const [fictitious, setFictitious] = useState(false);
	const fields = useLeftFields();

	// The answer follows the form: computed again at each change, from the values as they are.
	const confirmation = useMemo(() => confirmOpticalQuote(entry), [entry]);
	const today = localDay(new Date());
	const checks = useMemo(() => checkOpticalQuote(confirmation.quote, today), [confirmation, today]);
	const started = typedAny(controls(entry));
	const asked = useMemo(() => (started ? askedFields(checks) : new Set<string>()), [started, checks]);
	const unreadable = confirmation.invalid.filter((problem) => fields.shows(opticalFieldId(problem.side, problem.name)));

	function clear()
	{
		setEntry(emptyOpticalEntry());
		setFictitious(false);
		fields.reset();
	}

	return (
		<div className="optical">
			<Workspace
				{...barOf(checks, started)}
				answer={
					started ? (
						<>
							<Unreadable count={unreadable.length} />
							<OpticalResult checks={checks} onFindOptician={onFindOptician} />
						</>
					) : (
						<Waiting />
					)
				}
			>
				<form noValidate onSubmit={(event) => event.preventDefault()}>
					<h2 className="title">Devis d’optique</h2>
					<p>
						Recopiez la partie « Offre 100 % santé » du devis de votre opticien : le résultat se met à jour pendant la
						saisie. Rien n’est envoyé ni enregistré.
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
									setEntry(exampleOpticalQuote());
									setFictitious(true);
									fields.showAll();
								}}
							>
								Remplir avec un exemple
							</button>
						</div>
					)}
					<OpticalFields entry={entry} invalid={unreadable} onChange={setEntry} onLeave={fields.leave} asked={asked} />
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
