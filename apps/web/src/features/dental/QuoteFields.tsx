import type { Entry, EntryProblem, LineEntry, QuoteEntry } from "../../domain/dental/review.ts";
import type { DocumentFieldName, LineFieldName } from "../../domain/dental/types.ts";
import { EntryField } from "../form/EntryField.tsx";
import { fieldId } from "./marks.ts";
import { FIELD_LABELS } from "./text.ts";

type Choices = readonly (readonly [string, string])[];

type Control = {
	type?: "date";
	decimal?: boolean;
	unit?: string;
	options?: Choices;
	canBeAbsent?: boolean;
	error?: string;
};

const AMOUNT: Control = { decimal: true, unit: "€", error: "Montant illisible. Exemple : 24,90" };

const ASKED_AMOUNT: Control = { ...AMOUNT, canBeAbsent: true };

const DATE: Control = { type: "date", error: "Date invalide." };

const UNSET = ["", "Non saisi"] as const;

const NOTHING_SAID = ["absent", "Rien n’est indiqué"] as const;

const DOCUMENT_CONTROLS: Record<Exclude<DocumentFieldName, `total${string}`>, Control> = {
	quoteDate: DATE,
	validUntil: { ...DATE, canBeAbsent: true },
	madeIn: {
		options: [UNSET, ["ue", "Dans l’Union européenne"], ["hors-ue", "Hors de l’Union européenne"], NOTHING_SAID],
	},
	subcontracting: {
		options: [
			UNSET,
			["none", "Non"],
			["ue", "Oui, dans l’Union européenne"],
			["hors-ue", "Oui, hors de l’Union européenne"],
			["unplaced", "Oui, sans lieu indiqué"],
			NOTHING_SAID,
		],
	},
	alternatives: { options: [UNSET, ["yes", "Oui"], ["no", "Non"]] },
};

const TOTAL_NAMES = ["totalFeeCents", "totalBaseCents", "totalAmoCents", "totalRestCents"] as const;

/** In the order of the columns of the printed form. */
const LINE_CONTROLS: readonly (readonly [LineFieldName, Control])[] = [
	["treatment", {}],
	["tooth", {}],
	["code", { canBeAbsent: true }],
	["nature", {}],
	["material", { canBeAbsent: true }],
	["panier", {
		error: "Choisissez un panier.",
		options: [
			UNSET,
			["1", "1 · 100 % Santé"],
			["2", "2 · Modéré"],
			["3", "3 · Libre"],
			["4", "4 · Complémentaire santé solidaire"],
			["absent", "Absent du devis"],
		],
	}],
	// "Aucun" is a value here, so the field carries no currency.
	["limitCents", { decimal: true, canBeAbsent: true, error: "Indiquez un montant ou Aucun." }],
	["feeCents", ASKED_AMOUNT],
	["deviceCents", AMOUNT],
	["base", { canBeAbsent: true, error: "Indiquez un montant ou NR." }],
	["amoCents", ASKED_AMOUNT],
	["restCents", ASKED_AMOUNT],
];

export { fieldId };

type Props = {
	entry: QuoteEntry;
	/** Values to flag as unreadable. */
	invalid: readonly EntryProblem[];
	onChange: (entry: QuoteEntry) => void;
	/** When the person leaves a field, by its id. */
	onLeave: (id: string) => void;
	/** Fields that a question of the result is about, by id. */
	asked: ReadonlySet<string>;
	onAddLine: () => void;
	onRemoveLine: (index: number) => void;
};

export function QuoteFields({ entry, invalid, onChange, onLeave, asked, onAddLine, onRemoveLine }: Props)
{
	const isInvalid = (line: number | null, name: LineFieldName | DocumentFieldName) =>
		invalid.some((problem) => problem.line === line && problem.name === name);

	function documentField(name: DocumentFieldName, control: Control)
	{
		return (
			<EntryField
				key={name}
				id={fieldId(null, name)}
				label={FIELD_LABELS[name]}
				entry={entry.document[name]}
				invalid={isInvalid(null, name)}
				{...control}
				onChange={(changed) => onChange({ ...entry, document: { ...entry.document, [name]: changed } })}
				onLeave={() => onLeave(fieldId(null, name))}
				asks={asked.has(fieldId(null, name))}
			/>
		);
	}

	function changeLine(index: number, name: LineFieldName, changed: Entry)
	{
		const lines = entry.lines.map((line, at): LineEntry => (at === index ? { ...line, [name]: changed } : line));
		onChange({ ...entry, lines });
	}

	return (
		<>
			<fieldset>
				<legend>Le devis</legend>
				{(Object.keys(DOCUMENT_CONTROLS) as (keyof typeof DOCUMENT_CONTROLS)[])
					.map((name) => documentField(name, DOCUMENT_CONTROLS[name]))}
			</fieldset>
			{entry.lines.map((line, index) => (
				<fieldset key={index}>
					<legend>Ligne {index + 1}</legend>
					<div className="columns">
						{LINE_CONTROLS.map(([name, control]) => (
							<EntryField
								key={name}
								id={fieldId(index + 1, name)}
								label={FIELD_LABELS[name]}
								entry={line[name]}
								invalid={isInvalid(index + 1, name)}
								{...control}
								onChange={(changed) => changeLine(index, name, changed)}
								onLeave={() => onLeave(fieldId(index + 1, name))}
								asks={asked.has(fieldId(index + 1, name))}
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
				<legend>Ligne TOTAL du devis</legend>
				{TOTAL_NAMES.map((name) => documentField(name, AMOUNT))}
			</fieldset>
		</>
	);
}
