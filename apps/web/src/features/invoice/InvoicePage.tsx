import { useEffect, useState } from "react";

import {
	confirmInvoice,
	emptyInvoiceEntry,
	emptyInvoiceLine,
	type InvoiceConfirmation,
	type InvoiceEntry,
} from "../../domain/invoice/review.ts";
import { exampleInvoice } from "../../examples/invoice.ts";
import { invoiceFieldId, InvoiceFields } from "./InvoiceFields.tsx";
import { InvoiceResult } from "./InvoiceResult.tsx";

export function InvoicePage()
{
	const [entry, setEntry] = useState(emptyInvoiceEntry);
	// Something was typed, so the example must not replace it.
	const [started, setStarted] = useState(false);
	const [fictitious, setFictitious] = useState(false);
	const [confirmation, setConfirmation] = useState<InvoiceConfirmation | null>(null);

	const invalid = confirmation?.invalid ?? [];

	// The form is long, so the first value that cannot be read is brought into view.
	useEffect(() =>
	{
		const first = confirmation?.invalid[0];
		if (first !== undefined)
		{
			document.getElementById(invoiceFieldId(first.line, first.name))?.focus();
		}
	}, [confirmation]);

	// A result describes the values it was computed from, so any edit removes it.
	function change(next: InvoiceEntry)
	{
		setEntry(next);
		setStarted(true);
		setConfirmation(null);
	}

	function clear()
	{
		setEntry(emptyInvoiceEntry());
		setStarted(false);
		setFictitious(false);
		setConfirmation(null);
	}

	return (
		<div className="invoice">
			<form
				noValidate
				onSubmit={(event) =>
				{
					event.preventDefault();
					setConfirmation(confirmInvoice(entry));
				}}
			>
				<h2>Facture de soins</h2>
				<p>
					Recopiez la facture d’un cabinet, d’une clinique ou d’un hôpital, ligne par ligne, puis vérifiez. Rien n’est
					envoyé ni enregistré.
				</p>
				<p>Les lignes reconnues à leur libellé reçoivent une question à poser. L’application ne dit pas si une somme est due.</p>
				{fictitious && (
					<p>
						<strong className="badge">Fictif</strong> Facture inventée pour la démonstration.
					</p>
				)}
				{!started && (
					<div className="actions">
						<button
							type="button"
							onClick={() =>
							{
								change(exampleInvoice());
								setFictitious(true);
							}}
						>
							Remplir avec un exemple
						</button>
					</div>
				)}
				<InvoiceFields
					entry={entry}
					invalid={invalid}
					onChange={change}
					onAddLine={() => change({ ...entry, lines: [...entry.lines, emptyInvoiceLine()] })}
					onRemoveLine={(index) => change({ ...entry, lines: entry.lines.filter((_, at) => at !== index) })}
				/>
				{invalid.length > 0 && <p role="alert">Corrigez les champs signalés.</p>}
				<div className="actions sticky">
					<button type="submit">Vérifier la facture</button>
				</div>
				<div className="actions">
					<button type="button" onClick={clear}>
						Effacer cette facture
					</button>
				</div>
			</form>
			{confirmation !== null && invalid.length === 0 && <InvoiceResult invoice={confirmation.invoice} />}
		</div>
	);
}
