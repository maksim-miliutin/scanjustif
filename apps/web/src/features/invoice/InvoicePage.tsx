import { useMemo, useState } from "react";

import { typedAny } from "../../domain/documents/entry.ts";
import { checkInvoice } from "../../domain/invoice/check.ts";
import { confirmInvoice, emptyInvoiceEntry, emptyInvoiceLine, type InvoiceEntry } from "../../domain/invoice/review.ts";
import { exampleInvoice } from "../../examples/invoice.ts";
import { barOf } from "../form/questions.ts";
import { useLeftFields } from "../form/useLeftFields.ts";
import { Unreadable, Waiting } from "../form/Waiting.tsx";
import { Workspace } from "../form/Workspace.tsx";
import { InvoiceFields } from "./InvoiceFields.tsx";
import { askedFields, invoiceFieldId } from "./marks.ts";
import { InvoiceResult } from "./InvoiceResult.tsx";

function controls(entry: InvoiceEntry)
{
	return [...Object.values(entry.document), ...entry.lines.flatMap((line) => Object.values(line))];
}

export function InvoicePage()
{
	const [entry, setEntry] = useState(emptyInvoiceEntry);
	const [fictitious, setFictitious] = useState(false);
	const fields = useLeftFields();

	// The answer follows the form: computed again at each change, from the values as they are.
	const confirmation = useMemo(() => confirmInvoice(entry), [entry]);
	const checks = useMemo(() => checkInvoice(confirmation.invoice), [confirmation]);
	const started = typedAny(controls(entry));
	const asked = useMemo(() => (started ? askedFields(checks) : new Set<string>()), [started, checks]);
	const unreadable = confirmation.invalid.filter((problem) => fields.shows(invoiceFieldId(problem.line, problem.name)));

	function clear()
	{
		setEntry(emptyInvoiceEntry());
		setFictitious(false);
		fields.reset();
	}

	return (
		<div className="invoice">
			<Workspace
				{...barOf(checks, started)}
				answer={
					started ? (
						<>
							<Unreadable count={unreadable.length} />
							<InvoiceResult invoice={confirmation.invoice} checks={checks} />
						</>
					) : (
						<Waiting />
					)
				}
			>
				<form noValidate onSubmit={(event) => event.preventDefault()}>
					<h2 className="title">Facture de soins</h2>
					<p>
						Recopiez la facture d’un cabinet, d’une clinique ou d’un hôpital, ligne par ligne : le résultat se met à jour
						pendant la saisie. Rien n’est envoyé ni enregistré.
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
									setEntry(exampleInvoice());
									setFictitious(true);
									fields.showAll();
								}}
							>
								Remplir avec un exemple
							</button>
						</div>
					)}
					<InvoiceFields
						entry={entry}
						invalid={unreadable}
						onChange={setEntry}
						onLeave={fields.leave}
						asked={asked}
						onAddLine={() => setEntry({ ...entry, lines: [...entry.lines, emptyInvoiceLine()] })}
						onRemoveLine={(index) => setEntry({ ...entry, lines: entry.lines.filter((_, at) => at !== index) })}
					/>
					<div className="actions">
						<button type="button" onClick={clear}>
							Effacer cette facture
						</button>
					</div>
				</form>
			</Workspace>
		</div>
	);
}
