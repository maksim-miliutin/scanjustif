import type { Entry } from "../../domain/documents/entry.ts";

type Props = {
	id: string;
	label: string;
	entry: Entry;
	invalid: boolean;
	/** Shown under the field when its value cannot be read. */
	error?: string | undefined;
	type?: "text" | "date";
	decimal?: boolean;
	/** Shown inside the field, after the value: an amount is then read from the right. */
	unit?: string | undefined;
	/** Choices of a list, as value and text. Replaces the text field. */
	options?: readonly (readonly [string, string])[];
	/** Offers to mark the value as absent from the dental quote. A list offers it as a choice. */
	canBeAbsent?: boolean;
	onChange: (entry: Entry) => void;
	/** When the person leaves the field. */
	onLeave?: (() => void) | undefined;
	/** A question of the result is about this value: the field is marked. */
	asks?: boolean | undefined;
	/** Buttons that move the value down and up, named for a screen reader. */
	stepper?: { down: string; up: string; onStep: (direction: -1 | 1) => void } | undefined;
};

/** The value a list holds for "absent from the quote". */
const ABSENT = "absent";

export function EntryField(props: Props)
{
	const { id, label, entry, invalid, error, type = "text", decimal, unit, options, canBeAbsent, onChange, onLeave, asks, stepper } = props;
	const described = [invalid ? `${id}-error` : "", asks ? `${id}-asks` : ""].filter((each) => each !== "").join(" ") || undefined;
	const input = (
		<input
			id={id}
			type={type}
			inputMode={decimal ? "decimal" : undefined}
			autoComplete="off"
			value={entry.absent ? "" : entry.text}
			disabled={entry.absent}
			aria-invalid={invalid}
			aria-describedby={described}
			onChange={(event) => onChange({ text: event.target.value, absent: false })}
			onBlur={onLeave}
		/>
	);

	return (
		<div className={asks ? "field asks" : "field"}>
			<label htmlFor={id}>{label}</label>
			{asks && (
				<span id={`${id}-asks`} className="asks-sign">
					<span aria-hidden="true">?</span>
					<span className="visually-hidden">À demander : voir le résultat.</span>
				</span>
			)}
			{options === undefined ? (
				stepper !== undefined ? (
					<div className="stepper">
						<button type="button" aria-label={stepper.down} onClick={() => stepper.onStep(-1)}>
							−
						</button>
						{input}
						<button type="button" aria-label={stepper.up} onClick={() => stepper.onStep(1)}>
							+
						</button>
					</div>
				) : unit === undefined ? (
					input
				) : (
					<div className="unit">
						{input}
						<span aria-hidden="true">{unit}</span>
					</div>
				)
			) : (
				<select
					id={id}
					value={entry.absent ? ABSENT : entry.text}
					aria-invalid={invalid}
					aria-describedby={described}
					onBlur={onLeave}
					onChange={(event) =>
					{
						const absent = event.target.value === ABSENT;
						onChange({ text: absent ? "" : event.target.value, absent });
					}}
				>
					{options.map(([value, text]) => (
						<option key={value} value={value}>
							{text}
						</option>
					))}
				</select>
			)}
			{invalid && (
				<p id={`${id}-error`} className="error">
					{error}
				</p>
			)}
			{canBeAbsent && (
				<label className="absent">
					<input
						type="checkbox"
						aria-label={`${label} : absent du devis`}
						checked={entry.absent}
						// What was typed is kept, so that unticking brings it back.
						onChange={(event) => onChange({ text: entry.text, absent: event.target.checked })}
					/>
					Absent du devis
				</label>
			)}
		</div>
	);
}
