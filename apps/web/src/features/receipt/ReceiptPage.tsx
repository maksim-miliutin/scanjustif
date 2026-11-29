import { useState } from "react";

import { linesFromText } from "../../domain/documents/lines.ts";
import type { RecognizedLine } from "../../domain/documents/types.ts";
import { parseReceipt } from "../../domain/receipts/parse.ts";
import { emptyDraft } from "../../domain/receipts/review.ts";
import type { ReceiptDraft } from "../../domain/receipts/types.ts";
import { exampleReceipt } from "../../examples/receipt.ts";
import { ReceiptReview } from "./ReceiptReview.tsx";

type OpenReceipt = {
	draft: ReceiptDraft;
	lines: readonly RecognizedLine[];
	fictitious: boolean;
};

export function ReceiptPage()
{
	const [text, setText] = useState("");
	const [receipt, setReceipt] = useState<OpenReceipt | null>(null);

	function read(source: string, fictitious: boolean)
	{
		const lines = linesFromText(source);
		setReceipt({ draft: parseReceipt({ page: 1, lines }), lines, fictitious });
	}

	if (receipt !== null)
	{
		return (
			<ReceiptReview
				{...receipt}
				onClear={() =>
				{
					setReceipt(null);
					setText("");
				}}
			/>
		);
	}

	return (
		<form
			onSubmit={(event) =>
			{
				event.preventDefault();
				read(text, false);
			}}
		>
			<h2>Ticket de caisse</h2>
			<label htmlFor="receipt-text">Texte du ticket, ligne par ligne</label>
			<textarea id="receipt-text" rows={5} value={text} onChange={(event) => setText(event.target.value)} />
			<div className="actions">
				<button type="submit" disabled={text.trim() === ""}>
					Lire le texte
				</button>
				<button type="button" onClick={() => read(exampleReceipt, true)}>
					Essayer avec un exemple
				</button>
				<button type="button" onClick={() => setReceipt({ draft: emptyDraft(), lines: [], fictitious: false })}>
					Saisir les informations
				</button>
			</div>
		</form>
	);
}
