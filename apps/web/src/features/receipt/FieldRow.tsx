import type { FieldSource } from "../../domain/documents/types.ts";
import { proposalsFor } from "../../domain/receipts/review.ts";
import type { ReceiptDraft, ReceiptFieldName } from "../../domain/receipts/types.ts";
import { displayValue, FIELD_LABELS } from "./text.ts";

type Props = {
	name: ReceiptFieldName;
	draft: ReceiptDraft;
	input: string;
	invalid: boolean;
	/** Shown when a document was read and nothing was found for this field. */
	notFound?: string | undefined;
	onChange: (input: string) => void;
	onShowSource: (lineIds: readonly string[]) => void;
};

function errorFor(name: ReceiptFieldName): string
{
	if (name === "purchaseDate")
	{
		return "Date invalide.";
	}

	return name === "currency"
		? "Indiquez un code de trois lettres, par exemple EUR."
		: "Montant illisible. Exemple : 24,90";
}

export function FieldRow({ name, draft, input, invalid, notFound, onChange, onShowSource }: Props)
{
	const status = draft[name].status;
	const proposals = proposalsFor(draft, name);
	const isAmount = name.endsWith("Cents");

	function sourceButton(source: FieldSource)
	{
		if (source.kind !== "document")
		{
			return null;
		}

		return (
			<button type="button" onClick={() => onShowSource(source.lineIds)}>
				Voir sur le document
			</button>
		);
	}

	return (
		<div className="field">
			<label htmlFor={name}>{FIELD_LABELS[name]}</label>
			<input
				id={name}
				type={name === "purchaseDate" ? "date" : "text"}
				inputMode={isAmount ? "decimal" : undefined}
				autoComplete="off"
				value={input}
				aria-invalid={invalid}
				aria-describedby={`${name}-hint`}
				onChange={(event) => onChange(event.target.value)}
			/>
			<div id={`${name}-hint`} className="hint">
				{invalid && <p className="error">{errorFor(name)}</p>}
				{status === "suggested" && proposals[0] && (
					<p>
						Proposé d’après le document. {sourceButton(proposals[0].source)}
					</p>
				)}
				{status === "needs-review" && (
					<>
						<p>À vérifier.</p>
						<ul>
							{proposals.map((proposal) => (
								<li key={proposal.input} className="actions">
									<button type="button" onClick={() => onChange(proposal.input)}>
										Utiliser {displayValue(name, proposal.input, null)}
									</button>
									{sourceButton(proposal.source)}
								</li>
							))}
						</ul>
					</>
				)}
				{status === "missing" && notFound !== undefined && <p>{notFound}</p>}
			</div>
		</div>
	);
}
