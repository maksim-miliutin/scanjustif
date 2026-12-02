import { useEffect, useState } from "react";

import type { RecognizedLine } from "../../domain/documents/types.ts";
import { confirmReceipt, initialInputs, type Confirmation } from "../../domain/receipts/review.ts";
import type { ReceiptDraft, ReceiptFieldName } from "../../domain/receipts/types.ts";
import { PagePicture } from "../review/PagePicture.tsx";
import { FieldRow } from "./FieldRow.tsx";
import { ReceiptResult } from "./ReceiptResult.tsx";
import { SourceLines } from "./SourceLines.tsx";

type Props = {
	draft: ReceiptDraft;
	/** Empty when the user types everything. */
	lines: readonly RecognizedLine[];
	/** The imported page the lines were read from. */
	picture: HTMLCanvasElement | null;
	/** The lines were recognized on a picture, so they may be wrong. */
	recognized: boolean;
	fictitious: boolean;
	onClear: () => void;
};

const MAIN_FIELDS: readonly ReceiptFieldName[] = ["merchant", "purchaseDate", "totalCents", "currency"];

const PAYMENT_FIELDS: readonly ReceiptFieldName[] = [
	"subtotalCents",
	"discountCents",
	"tenderedCents",
	"cardCents",
	"changeCents",
];

const NOT_FOUND: Partial<Record<ReceiptFieldName, string>> = {
	merchant: "Le commerçant n’a pas été trouvé.",
	purchaseDate: "La date n’a pas été trouvée.",
	totalCents: "Le total n’a pas été trouvé.",
	currency: "Devise non lue sur le document : l’euro est proposé.",
};

export function ReceiptReview(props: Props)
{
	const { draft, lines, picture, recognized, fictitious, onClear } = props;
	const [inputs, setInputs] = useState(() => initialInputs(draft));
	const [confirmation, setConfirmation] = useState<Confirmation | null>(null);
	const [highlighted, setHighlighted] = useState<{ lineIds: readonly string[] }>({ lineIds: [] });
	const invalid = confirmation?.invalid ?? [];
	// The picture takes focus when it can outline the line. Otherwise the text list does.
	const onPicture =
		picture !== null && lines.some((line) => line.polygon !== null && highlighted.lineIds.includes(line.id));

	// The first value that cannot be read is brought into view, as the message alone may be out of sight.
	useEffect(() =>
	{
		const first = confirmation?.invalid[0];
		if (first !== undefined)
		{
			document.getElementById(first)?.focus();
		}
	}, [confirmation]);

	// A result describes the values it was computed from, so any edit removes it.
	function change(name: ReceiptFieldName, input: string)
	{
		setInputs((current) => ({ ...current, [name]: input }));
		setConfirmation(null);
	}

	function row(name: ReceiptFieldName)
	{
		return (
			<FieldRow
				key={name}
				name={name}
				draft={draft}
				input={inputs[name]}
				invalid={invalid.includes(name)}
				notFound={lines.length > 0 ? NOT_FOUND[name] : undefined}
				onChange={(input) => change(name, input)}
				onShowSource={(lineIds) => setHighlighted({ lineIds })}
			/>
		);
	}

	return (
		<div className="review">
			<form
				noValidate
				onSubmit={(event) =>
				{
					event.preventDefault();
					setConfirmation(confirmReceipt(draft, inputs));
				}}
			>
				<h2>Vérifiez les informations</h2>
				{recognized && (
					<p>Texte reconnu automatiquement sur l’image&nbsp;: comparez chaque valeur avec le document.</p>
				)}
				{fictitious && (
					<p>
						<strong className="badge">Fictif</strong> Ticket inventé pour la démonstration.
					</p>
				)}
				{MAIN_FIELDS.map(row)}
				<fieldset>
					<legend>Paiement et remise, s’ils sont imprimés</legend>
					{PAYMENT_FIELDS.map(row)}
				</fieldset>
				{invalid.length > 0 && <p role="alert">Corrigez les champs signalés.</p>}
				<div className="actions sticky">
					<button type="submit">Vérifier le document</button>
				</div>
				<div className="actions">
					<button type="button" onClick={onClear}>
						Effacer ce document
					</button>
				</div>
			</form>
			{confirmation !== null && invalid.length === 0 && (
				<ReceiptResult draft={draft} receipt={confirmation.receipt} />
			)}
			{(picture !== null || lines.length > 0) && (
				<div className="source">
					{picture !== null && <PagePicture picture={picture} lines={lines} highlighted={highlighted} />}
					{lines.length > 0 && <SourceLines lines={lines} highlighted={highlighted} takesFocus={!onPicture} />}
				</div>
			)}
		</div>
	);
}
