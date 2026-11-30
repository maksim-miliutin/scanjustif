import { useRef, useState } from "react";

import { linesFromText } from "../../domain/documents/lines.ts";
import type { RecognizedLine } from "../../domain/documents/types.ts";
import { parseReceipt } from "../../domain/receipts/parse.ts";
import { emptyDraft } from "../../domain/receipts/review.ts";
import type { ReceiptDraft } from "../../domain/receipts/types.ts";
import { exampleReceipt } from "../../examples/receipt.ts";
import { CameraCapture } from "../capture/CameraCapture.tsx";
import { DocumentPreview } from "../capture/DocumentPreview.tsx";
import { FileImport } from "../capture/FileImport.tsx";
import {
	openDocument,
	pictureDocument,
	type OpenProblem,
	type SourceDocument,
	type SourcePage,
} from "../capture/openDocument.ts";
import { PROBLEM_MESSAGES } from "../capture/text.ts";
import { ReceiptReview } from "./ReceiptReview.tsx";

type OpenReceipt = {
	draft: ReceiptDraft;
	lines: readonly RecognizedLine[];
	picture: HTMLCanvasElement | null;
	fictitious: boolean;
};

type View =
	| { name: "start"; problem?: OpenProblem }
	| { name: "camera" }
	| { name: "opening" }
	| { name: "preview"; source: SourceDocument; page: SourcePage; busy: boolean; photo: boolean }
	| { name: "review"; receipt: OpenReceipt };

export function ReceiptPage()
{
	const [text, setText] = useState("");
	const [pasting, setPasting] = useState(false);
	const [view, setView] = useState<View>({ name: "start" });
	const source = useRef<SourceDocument | null>(null);
	// Raised on every new request and on every reset. An answer to an older one is dropped.
	const request = useRef(0);

	// Drops the open document and whatever is still being prepared. Typed text stays.
	function leave(next: View = { name: "start" })
	{
		request.current += 1;
		source.current?.close();
		source.current = null;
		setView(next);
	}

	function clear()
	{
		setText("");
		setPasting(false);
		leave();
	}

	function read(typed: string, fictitious: boolean)
	{
		const lines = linesFromText(typed);
		const draft = parseReceipt({ page: 1, lines });
		setView({ name: "review", receipt: { draft, lines, picture: null, fictitious } });
	}

	async function showPage(opened: SourceDocument, number: number, photo: boolean)
	{
		source.current = opened;
		const current = ++request.current;
		try
		{
			const page = await opened.loadPage(number);
			if (current === request.current)
			{
				setView({ name: "preview", source: opened, page, busy: false, photo });
			}
		}
		catch
		{
			if (current === request.current)
			{
				leave({ name: "start", problem: "unreadable" });
			}
		}
	}

	async function open(file: File, photo: boolean)
	{
		const current = ++request.current;
		setView({ name: "opening" });
		const opening = await openDocument(file);
		if (current !== request.current)
		{
			if (opening.ok)
			{
				opening.document.close();
			}

			return;
		}

		if (!opening.ok)
		{
			leave({ name: "start", problem: opening.problem });

			return;
		}

		await showPage(opening.document, 1, photo);
	}

	function typeBy(picture: HTMLCanvasElement | null)
	{
		setView({ name: "review", receipt: { draft: emptyDraft(), lines: [], picture, fictitious: false } });
	}

	if (view.name === "review")
	{
		return <ReceiptReview {...view.receipt} onClear={clear} />;
	}

	if (view.name === "camera")
	{
		return (
			<CameraCapture
				onPhoto={(picture) => void showPage(pictureDocument(picture), 1, true)}
				onFile={(file) => void open(file, true)}
				onClose={() => leave()}
			/>
		);
	}

	if (view.name === "opening")
	{
		return (
			<section aria-labelledby="opening-title">
				<h2 id="opening-title">Ouverture du document</h2>
				<p role="status">Lecture du fichier sur cet appareil…</p>
				<button type="button" onClick={() => leave()}>
					Annuler
				</button>
			</section>
		);
	}

	if (view.name === "preview")
	{
		const { source: opened, page } = view;

		return (
			<DocumentPreview
				page={page}
				pageCount={opened.pageCount}
				busy={view.busy}
				onChoosePage={(number) =>
				{
					setView({ ...view, busy: true });
					void showPage(opened, number, view.photo);
				}}
				onRead={() =>
				{
					if (page.text !== null)
					{
						const { lines } = page.text;
						const draft = parseReceipt(page.text);
						setView({ name: "review", receipt: { draft, lines, picture: page.picture, fictitious: false } });
					}
				}}
				onType={() => typeBy(page.picture)}
				onRetake={view.photo ? () => leave({ name: "camera" }) : null}
				onClear={clear}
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
			{view.problem !== undefined && <p role="alert">{PROBLEM_MESSAGES[view.problem]}</p>}
			<div className="actions">
				<button type="button" onClick={() => setView({ name: "camera" })}>
					Prendre une photo
				</button>
			</div>
			<FileImport onFile={(file) => void open(file, false)} />
			<div className="actions">
				<button type="button" onClick={() => typeBy(null)}>
					Saisir les informations
				</button>
				<button type="button" onClick={() => read(exampleReceipt, true)}>
					Essayer avec un exemple
				</button>
			</div>
			{/* Less common, so it is folded to keep the other ways in sight on a small phone. */}
			<details open={pasting} onToggle={(event) => setPasting(event.currentTarget.open)}>
				<summary>Coller le texte du ticket</summary>
				<label htmlFor="receipt-text">Texte du ticket, ligne par ligne</label>
				<textarea id="receipt-text" rows={5} value={text} onChange={(event) => setText(event.target.value)} />
				<div className="actions">
					<button type="submit" disabled={text.trim() === ""}>
						Lire le texte
					</button>
				</div>
			</details>
		</form>
	);
}
