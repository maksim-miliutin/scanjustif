import type { Entry } from "../../domain/documents/entry.ts";
import { stepPower, type LensEntry, type OpticalEntry, type OpticalProblem } from "../../domain/optical/review.ts";
import type { DocumentFieldName, LensFieldName, Side } from "../../domain/optical/types.ts";
import { EntryField } from "../form/EntryField.tsx";
import { opticalFieldId } from "./marks.ts";
import { OPTICAL_FIELD_LABELS } from "./text.ts";

type Control = {
	type?: "date";
	decimal?: boolean;
	unit?: string;
	options?: readonly (readonly [string, string])[];
	canBeAbsent?: boolean;
	error?: string;
};

const AMOUNT: Control = { decimal: true, unit: "€", error: "Montant illisible. Exemple : 24,90" };

const POWER: Control = { error: "Valeur illisible. Exemple : -2,25 ou plan" };

const DATES: readonly (readonly [DocumentFieldName, Control])[] = [
	["issued", { type: "date", error: "Date invalide." }],
	["validUntil", { type: "date", canBeAbsent: true, error: "Date invalide ou antérieure au devis." }],
];

const OFFER: readonly DocumentFieldName[] = ["frameCents", "adaptationCents", "pairingCents", "supplementsCents"];

const TOTALS: readonly DocumentFieldName[] = ["subtotalCents", "amoCents", "amcCents", "remainingCents"];

const LENS: readonly (readonly [LensFieldName, Control])[] = [
	[
		"design",
		{
			options: [
				["", "Non saisi"],
				["unifocal", "Unifocal"],
				["progressive", "Progressif"],
				["multifocal", "Multifocal (bifocal, trifocal)"],
			],
		},
	],
	["sphere", POWER],
	["cylinder", POWER],
	["priceCents", AMOUNT],
];

const SIDES: Record<Side, string> = { right: "Verre droit", left: "Verre gauche" };

/** How the buttons of a power name it: "Diminuer la sphère du verre droit". */
const POWERS: Partial<Record<LensFieldName, string>> = { sphere: "la sphère", cylinder: "le cylindre" };

export { opticalFieldId };

type Props = {
	entry: OpticalEntry;
	/** Values to flag as unreadable. */
	invalid: readonly OpticalProblem[];
	onChange: (entry: OpticalEntry) => void;
	/** When the person leaves a field, by its id. */
	onLeave: (id: string) => void;
	/** Fields that a question of the result is about, by id. */
	asked: ReadonlySet<string>;
};

export function OpticalFields({ entry, invalid, onChange, onLeave, asked }: Props)
{
	const isInvalid = (side: Side | null, name: LensFieldName | DocumentFieldName) =>
		invalid.some((problem) => problem.side === side && problem.name === name);

	function documentField(name: DocumentFieldName, control: Control = AMOUNT)
	{
		return (
			<EntryField
				key={name}
				id={opticalFieldId(null, name)}
				label={OPTICAL_FIELD_LABELS[name]}
				entry={entry.document[name]}
				invalid={isInvalid(null, name)}
				{...control}
				onChange={(changed) => onChange({ ...entry, document: { ...entry.document, [name]: changed } })}
				onLeave={() => onLeave(opticalFieldId(null, name))}
				asks={asked.has(opticalFieldId(null, name))}
			/>
		);
	}

	function lens(side: Side)
	{
		const change = (name: LensFieldName, changed: Entry) =>
			onChange({ ...entry, [side]: { ...entry[side], [name]: changed } satisfies LensEntry });

		return (
			<fieldset key={side} className="lens">
				<legend>{SIDES[side]}</legend>
				<div className="lens-grid">
					{LENS.map(([name, control]) => (
						<EntryField
							key={name}
							id={opticalFieldId(side, name)}
							label={OPTICAL_FIELD_LABELS[name]}
							entry={entry[side][name]}
							invalid={isInvalid(side, name)}
							{...control}
							onChange={(changed) => change(name, changed)}
							onLeave={() => onLeave(opticalFieldId(side, name))}
							asks={asked.has(opticalFieldId(side, name))}
							stepper={
								POWERS[name] === undefined
									? undefined
									: {
										down: `Diminuer ${POWERS[name]} du ${SIDES[side].toLowerCase()}`,
										up: `Augmenter ${POWERS[name]} du ${SIDES[side].toLowerCase()}`,
										onStep: (direction) => change(name, { text: stepPower(entry[side][name].text, direction), absent: false }),
									}
							}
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
				<div className="columns">{DATES.map(([name, control]) => documentField(name, control))}</div>
			</fieldset>
			<fieldset>
				<legend>Offre 100 % santé</legend>
				<label className={asked.has(opticalFieldId(null, "offer")) ? "absent asks" : "absent"}>
					<input
						id={opticalFieldId(null, "offer")}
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
							Recopiez les prix TTC. La sphère et le cylindre sont sur l’ordonnance, par exemple -2,25 et +0,75 ;
							écrivez 0 s’il n’y a pas de cylindre. Avec eux, chaque verre est comparé à son prix limite exact.
						</p>
						{documentField("frameCents")}
						{lens("right")}
						{lens("left")}
						<div className="pairs">{OFFER.slice(1).map((name) => documentField(name))}</div>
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
