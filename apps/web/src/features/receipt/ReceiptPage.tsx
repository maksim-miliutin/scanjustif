import { useEffect, useRef, useState } from "react";

import { linesFromText } from "../../domain/documents/lines.ts";
import type { RecognizedLine } from "../../domain/documents/types.ts";
import { parseReceipt } from "../../domain/receipts/parse.ts";
import { emptyDraft } from "../../domain/receipts/review.ts";
import type { ReceiptDraft } from "../../domain/receipts/types.ts";
import { exampleReceipt } from "../../examples/receipt.ts";
import {
	readPicture,
	type OcrProgress,
	type OcrResult,
	type OcrTask,
} from "../../integrations/ocr/reader.ts";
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
import { PROBLEM_MESSAGES, type ReadingProblem } from "../capture/text.ts";
import { ReceiptReview } from "./ReceiptReview.tsx";

type OpenReceipt = {
	draft: ReceiptDraft;
	lines: readonly RecognizedLine[];
	picture: HTMLCanvasElement | null;
	/** The lines were recognized on a picture, so they may be wrong. */
	recognized: boolean;
	fictitious: boolean;
};

type Preview = {
	name: "preview";
	source: SourceDocument;
	page: SourcePage;
	busy: boolean;
	photo: boolean;
	reading: OcrProgress | null;
	problem: ReadingProblem | null;
};

type View =
	| { name: "start"; problem?: OpenProblem }
	| { name: "camera" }
	| { name: "opening" }
	| Preview
	| { name: "review"; receipt: OpenReceipt };

type Props = {
	/** Told whether something other than the starting screen is shown. */
	onBusyChange: (busy: boolean) => void;
};

export function ReceiptPage({ onBusyChange }: Props)
{
	const [text, setText] = useState("");
	const [pasting, setPasting] = useState(false);
	const [view, setView] = useState<View>({ name: "start" });
	const source = useRef<SourceDocument | null>(null);
	// Raised on every new request and on every reset. An answer to an older one is dropped.
	const request = useRef(0);
	const reading = useRef<OcrTask | null>(null);
	const busy = view.name !== "start";
	useEffect(() =>
	{
		onBusyChange(busy);
	}, [busy, onBusyChange]);

	function stopReading()
	{
		request.current += 1;
		reading.current?.cancel();
		reading.current = null;
	}

	// Drops the open document and whatever is still being prepared. Typed text stays.
	function leave(next: View = { name: "start" })
	{
		stopReading();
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
		setView({ name: "review", receipt: { draft, lines, picture: null, recognized: false, fictitious } });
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
				setView({ name: "preview", source: opened, page, busy: false, photo, reading: null, problem: null });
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
		stopReading();
		const receipt = { draft: emptyDraft(), lines: [], picture, recognized: false, fictitious: false };
		setView({ name: "review", receipt });
	}

	// Changes the preview only while it is on screen.
	function updatePreview(change: Partial<Pick<Preview, "reading" | "problem">>)
	{
		setView((current) => (current.name === "preview" ? { ...current, ...change } : current));
	}

	async function recognize(picture: HTMLCanvasElement, number: number)
	{
		stopReading();
		const current = request.current;
		updatePreview({ reading: { stage: "loading", fraction: 0 }, problem: null });
		let answer: OcrResult;
		try
		{
			// The engine is large, so it is downloaded only when first asked for.
			const { createOcrWorker } = await import("../../integrations/ocr/load.ts");
			if (current !== request.current)
			{
				return;
			}

			const task = readPicture(createOcrWorker, picture, number, (progress) =>
			{
				if (current === request.current)
				{
					updatePreview({ reading: progress });
				}
			});
			reading.current = task;
			answer = await task.result;
		}
		catch
		{
			answer = { ok: false, problem: "failed" };
		}

		if (current !== request.current)
		{
			return;
		}

		reading.current = null;
		if (!answer.ok || answer.page.lines.length === 0)
		{
			updatePreview({ reading: null, problem: answer.ok ? "empty" : "failed" });

			return;
		}

		const { lines } = answer.page;
		const draft = parseReceipt(answer.page);
		setView({ name: "review", receipt: { draft, lines, picture, recognized: true, fictitious: false } });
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
				reading={view.reading}
				problem={view.problem}
				onChoosePage={(number) =>
				{
					setView({ ...view, busy: true, problem: null });
					void showPage(opened, number, view.photo);
				}}
				onRead={(picture) =>
				{
					if (page.text === null)
					{
						void recognize(picture, page.number);

						return;
					}

					const { lines } = page.text;
					const draft = parseReceipt(page.text);
					setView({ name: "review", receipt: { draft, lines, picture, recognized: false, fictitious: false } });
				}}
				onType={typeBy}
				onCancelReading={() =>
				{
					stopReading();
					updatePreview({ reading: null });
				}}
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
			<h2 className="title">Ticket de caisse</h2>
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
