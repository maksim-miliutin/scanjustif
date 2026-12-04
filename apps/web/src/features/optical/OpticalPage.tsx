import { useEffect, useState } from "react";

import {
	confirmOpticalQuote,
	emptyOpticalEntry,
	type OpticalConfirmation,
	type OpticalEntry,
} from "../../domain/optical/review.ts";
import { exampleOpticalQuote } from "../../examples/optical.ts";
import { opticalFieldId, OpticalFields } from "./OpticalFields.tsx";
import { OpticalResult } from "./OpticalResult.tsx";

export function OpticalPage()
{
	const [entry, setEntry] = useState(emptyOpticalEntry);
	// Something was typed, so the example must not replace it.
	const [started, setStarted] = useState(false);
	const [fictitious, setFictitious] = useState(false);
	const [confirmation, setConfirmation] = useState<OpticalConfirmation | null>(null);

	const invalid = confirmation?.invalid ?? [];

	// The form is long, so the first value that cannot be read is brought into view.
	useEffect(() =>
	{
		const first = confirmation?.invalid[0];
		if (first !== undefined)
		{
			document.getElementById(opticalFieldId(first.side, first.name))?.focus();
		}
	}, [confirmation]);

	// A result describes the values it was computed from, so any edit removes it.
	function change(next: OpticalEntry)
	{
		setEntry(next);
		setStarted(true);
		setConfirmation(null);
	}

	function clear()
	{
		setEntry(emptyOpticalEntry());
		setStarted(false);
		setFictitious(false);
		setConfirmation(null);
	}

	return (
		<div className="optical">
			<form
				noValidate
				onSubmit={(event) =>
				{
					event.preventDefault();
					setConfirmation(confirmOpticalQuote(entry));
				}}
			>
				<h2>Devis d’optique</h2>
				<p>
					Recopiez la partie « Offre 100 % santé » du devis de votre opticien, puis vérifiez. Rien n’est envoyé ni
					enregistré.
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
								change(exampleOpticalQuote());
								setFictitious(true);
							}}
						>
							Remplir avec un exemple
						</button>
					</div>
				)}
				<OpticalFields entry={entry} invalid={invalid} onChange={change} />
				{invalid.length > 0 && <p role="alert">Corrigez les champs signalés.</p>}
				<div className="actions sticky">
					<button type="submit">Vérifier le devis</button>
				</div>
				<div className="actions">
					<button type="button" onClick={clear}>
						Effacer ce devis
					</button>
				</div>
			</form>
			{confirmation !== null && invalid.length === 0 && <OpticalResult quote={confirmation.quote} />}
		</div>
	);
}
