import { useEffect, useState } from "react";

import {
	confirmQuote,
	emptyEntry,
	emptyLine,
	type QuoteConfirmation,
	type QuoteEntry,
} from "../../domain/dental/review.ts";
import { exampleQuote } from "../../examples/quote.ts";
import { fieldId, QuoteFields } from "./QuoteFields.tsx";
import { QuoteResult } from "./QuoteResult.tsx";

export function DentalPage()
{
	const [entry, setEntry] = useState(emptyEntry);
	// Something was typed or loaded, so the example must not replace it.
	const [started, setStarted] = useState(false);
	const [fictitious, setFictitious] = useState(false);
	const [confirmation, setConfirmation] = useState<QuoteConfirmation | null>(null);
	const invalid = confirmation?.invalid ?? [];

	// The form is long, so the first value that cannot be read is brought into view.
	useEffect(() =>
	{
		const first = confirmation?.invalid[0];
		if (first !== undefined)
		{
			document.getElementById(fieldId(first.line, first.name))?.focus();
		}
	}, [confirmation]);

	// A result describes the values it was computed from, so any edit removes it.
	function change(next: QuoteEntry)
	{
		setEntry(next);
		setStarted(true);
		setConfirmation(null);
	}

	function clear()
	{
		setEntry(emptyEntry());
		setStarted(false);
		setFictitious(false);
		setConfirmation(null);
	}

	return (
		<div className="quote">
			<form
				noValidate
				onSubmit={(event) =>
				{
					event.preventDefault();
					setConfirmation(confirmQuote(entry));
				}}
			>
				<h2>Devis dentaire</h2>
				<p>Recopiez les valeurs du devis, puis vérifiez. Rien n’est envoyé ni enregistré.</p>
				<p>
					Prévu pour le devis des soins et prothèses dentaires. L’orthodontie et les autres formulaires ne sont pas pris
					en charge.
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
								change(exampleQuote());
								setFictitious(true);
							}}
						>
							Remplir avec un exemple
						</button>
					</div>
				)}
				<QuoteFields
					entry={entry}
					invalid={invalid}
					onChange={change}
					onAddLine={() => change({ ...entry, lines: [...entry.lines, emptyLine()] })}
					onRemoveLine={(index) => change({ ...entry, lines: entry.lines.filter((_, at) => at !== index) })}
				/>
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
			{confirmation !== null && invalid.length === 0 && <QuoteResult quote={confirmation.quote} />}
		</div>
	);
}
