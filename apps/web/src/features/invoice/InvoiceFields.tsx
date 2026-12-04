import type { Entry } from "../../domain/documents/entry.ts";
import type { InvoiceEntry, InvoiceLineEntry, InvoiceProblem } from "../../domain/invoice/review.ts";
import type { DocumentFieldName, LineFieldName } from "../../domain/invoice/types.ts";
import { EntryField } from "../form/EntryField.tsx";
import { invoiceFieldId } from "./marks.ts";
import { INVOICE_FIELD_LABELS } from "./text.ts";

type Control = {
	type?: "date";
	decimal?: boolean;
	unit?: string;
	options?: readonly (readonly [string, string])[];
	error?: string;
};

const AMOUNT: Control = { decimal: true, unit: "€", error: "Montant illisible. Exemple : 24,90" };

const STAY_CONTROLS: readonly (readonly [Exclude<DocumentFieldName, "totalCents">, Control])[] = [
	["admission", { type: "date", error: "Date invalide." }],
	["discharge", { type: "date", error: "Date invalide ou antérieure à l’entrée." }],
	["psychiatry", { options: [["", "Non saisi"], ["no", "Non"], ["yes", "Oui"]] }],
];

const LINE_CONTROLS: readonly (readonly [LineFieldName, Control])[] = [
	["label", {}],
	["amountCents", AMOUNT],
];

export { invoiceFieldId };

type Props = {
	entry: InvoiceEntry;
	/** Values to flag as unreadable. */
	invalid: readonly InvoiceProblem[];
	onChange: (entry: InvoiceEntry) => void;
	/** When the person leaves a field, by its id. */
	onLeave: (id: string) => void;
	/** Fields that a question of the result is about, by id. */
	asked: ReadonlySet<string>;
	onAddLine: () => void;
	onRemoveLine: (index: number) => void;
};

export function InvoiceFields({ entry, invalid, onChange, onLeave, asked, onAddLine, onRemoveLine }: Props)
{
	const isInvalid = (line: number | null, name: LineFieldName | DocumentFieldName) =>
		invalid.some((problem) => problem.line === line && problem.name === name);

	function documentField(name: DocumentFieldName, control: Control)
	{
		return (
			<EntryField
				key={name}
				id={invoiceFieldId(null, name)}
				label={INVOICE_FIELD_LABELS[name]}
				entry={entry.document[name]}
				invalid={isInvalid(null, name)}
				{...control}
				onChange={(changed) => onChange({ ...entry, document: { ...entry.document, [name]: changed } })}
				onLeave={() => onLeave(invoiceFieldId(null, name))}
				asks={asked.has(invoiceFieldId(null, name))}
			/>
		);
	}

	function changeLine(index: number, name: LineFieldName, changed: Entry)
	{
		const lines = entry.lines.map((line, at): InvoiceLineEntry => (at === index ? { ...line, [name]: changed } : line));
		onChange({ ...entry, lines });
	}

	return (
		<>
			<fieldset>
				<legend>Séjour ou soins</legend>
				{STAY_CONTROLS.map(([name, control]) => documentField(name, control))}
			</fieldset>
			{entry.lines.map((line, index) => (
				<fieldset key={index}>
					<legend>Ligne {index + 1}</legend>
					<div className="columns">
						{LINE_CONTROLS.map(([name, control]) => (
							<EntryField
								key={name}
								id={invoiceFieldId(index + 1, name)}
								label={INVOICE_FIELD_LABELS[name]}
								entry={line[name]}
								invalid={isInvalid(index + 1, name)}
								{...control}
								onChange={(changed) => changeLine(index, name, changed)}
								onLeave={() => onLeave(invoiceFieldId(index + 1, name))}
								asks={asked.has(invoiceFieldId(index + 1, name))}
							/>
						))}
					</div>
					{entry.lines.length > 1 && (
						<button type="button" onClick={() => onRemoveLine(index)}>
							Retirer la ligne {index + 1}
						</button>
					)}
				</fieldset>
			))}
			<div className="actions">
				<button type="button" onClick={onAddLine}>
					Ajouter une ligne
				</button>
			</div>
			<fieldset>
				<legend>Total de la facture</legend>
				{documentField("totalCents", AMOUNT)}
			</fieldset>
		</>
	);
}
