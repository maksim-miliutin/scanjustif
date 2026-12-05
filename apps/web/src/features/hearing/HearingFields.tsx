import type { Entry } from "../../domain/documents/entry.ts";
import type { AidEntry, HearingEntry, HearingProblem } from "../../domain/hearing/review.ts";
import type { AidFieldName, DocumentFieldName, Ear } from "../../domain/hearing/types.ts";
import { EntryField } from "../form/EntryField.tsx";
import { hearingFieldId } from "./marks.ts";
import { HEARING_FIELD_LABELS, ITEM_TITLES } from "./text.ts";

type Control = {
	type?: "date";
	decimal?: boolean;
	unit?: string;
	options?: readonly (readonly [string, string])[];
	canBeAbsent?: boolean;
	error?: string;
};

const AMOUNT: Control = { decimal: true, unit: "€", error: "Montant illisible. Exemple : 950,00" };

const HEAD: readonly (readonly [DocumentFieldName, Control])[] = [
	["issued", { type: "date", error: "Date invalide." }],
	["validUntil", { type: "date", canBeAbsent: true, error: "Date invalide ou antérieure au devis." }],
	["prescribed", { type: "date", canBeAbsent: true, error: "Date invalide." }],
	[
		"group",
		{
			options: [
				["", "Non saisi"],
				["adult", "20 ans et plus"],
				["young", "Moins de 20 ans, ou cécité"],
			],
		},
	],
];

const TOTALS: readonly DocumentFieldName[] = ["totalCents", "amoCents", "amcCents", "remainingCents"];

const AID: readonly (readonly [AidFieldName, Control])[] = [
	[
		"fitting",
		{
			options: [
				["", "Non saisi"],
				["first", "Premier appareillage"],
				["renewal", "Renouvellement"],
			],
		},
	],
	["previous", { type: "date", error: "Date invalide ou postérieure au devis." }],
	["priceCents", AMOUNT],
];

type Props = {
	entry: HearingEntry;
	/** Values to flag as unreadable. */
	invalid: readonly HearingProblem[];
	onChange: (entry: HearingEntry) => void;
	/** When the person leaves a field, by its id. */
	onLeave: (id: string) => void;
	/** Fields that a question of the result is about, by id. */
	asked: ReadonlySet<string>;
};

export function HearingFields({ entry, invalid, onChange, onLeave, asked }: Props)
{
	const isInvalid = (ear: Ear | null, name: AidFieldName | DocumentFieldName) =>
		invalid.some((problem) => problem.ear === ear && problem.name === name);

	function documentField(name: DocumentFieldName, control: Control = AMOUNT)
	{
		return (
			<EntryField
				key={name}
				id={hearingFieldId(null, name)}
				label={HEARING_FIELD_LABELS[name]}
				entry={entry.document[name]}
				invalid={isInvalid(null, name)}
				{...control}
				onChange={(changed) => onChange({ ...entry, document: { ...entry.document, [name]: changed } })}
				onLeave={() => onLeave(hearingFieldId(null, name))}
				asks={asked.has(hearingFieldId(null, name))}
			/>
		);
	}

	function aid(ear: Ear)
	{
		const change = (name: AidFieldName, changed: Entry) =>
			onChange({ ...entry, [ear]: { ...entry[ear], [name]: changed } satisfies AidEntry });
		// The date of the previous aid is asked only for a renewal; what was typed stays if the choice changes back.
		const shown = AID.filter(([name]) => name !== "previous" || entry[ear].fitting.text === "renewal");

		return (
			<fieldset key={ear} className="ear">
				<legend>{ITEM_TITLES[ear]}</legend>
				<div className="ear-grid">
					{shown.map(([name, control]) => (
						<EntryField
							key={name}
							id={hearingFieldId(ear, name)}
							label={HEARING_FIELD_LABELS[name]}
							entry={entry[ear][name]}
							invalid={isInvalid(ear, name)}
							{...control}
							onChange={(changed) => change(name, changed)}
							onLeave={() => onLeave(hearingFieldId(ear, name))}
							asks={asked.has(hearingFieldId(ear, name))}
						/>
					))}
				</div>
			</fieldset>
		);
	}

	const empty = entry.document.offer.absent;

	return (
		<>
			<fieldset>
				<legend>Devis</legend>
				<div className="columns">{HEAD.map(([name, control]) => documentField(name, control))}</div>
			</fieldset>
			<fieldset>
				<legend>Offre 100 % santé</legend>
				<label className={asked.has(hearingFieldId(null, "offer")) ? "absent asks" : "absent"}>
					<input
						id={hearingFieldId(null, "offer")}
						type="checkbox"
						checked={empty}
						// What was typed in the offer is kept, so that unticking brings it back.
						onChange={(event) => onChange({ ...entry, document: { ...entry.document, offer: { text: "", absent: event.target.checked } } })}
					/>
					Cette partie du devis est vide
				</label>
				{!empty && (
					<>
						<p className="hint">
							Recopiez les prix TTC, oreille par oreille. Pour un renouvellement, la date du précédent appareillage est en
							haut du devis.
						</p>
						{aid("right")}
						{aid("left")}
						{documentField("suppliesCents")}
					</>
				)}
			</fieldset>
			{!empty && (
				<fieldset>
					<legend>Totaux de l’offre 100 % santé</legend>
					<div className="pairs">{TOTALS.map((name) => documentField(name))}</div>
				</fieldset>
			)}
		</>
	);
}
