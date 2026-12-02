import { useEffect, useRef, useState } from "react";

import {
	confirmQuote,
	emptyEntry,
	emptyLine,
	type QuoteConfirmation,
	type QuoteEntry,
} from "../../domain/dental/review.ts";
import { exampleQuote } from "../../examples/quote.ts";
import { CameraCapture } from "../capture/CameraCapture.tsx";
import { FileImport } from "../capture/FileImport.tsx";
import { fieldId, QuoteFields } from "./QuoteFields.tsx";
import { QuoteResult } from "./QuoteResult.tsx";
import { FILE_MESSAGES } from "./fileText.ts";
import { readQuoteFile, readQuotePicture, type QuoteFileReading } from "./readQuoteFile.ts";
import { openingStatus, readNotice, type QuoteProgress } from "./text.ts";

/** Where the values of the form came from, when a file filled it. */
type Reading =
	| { status: "opening"; progress: QuoteProgress | null }
	| { status: "failed"; message: string }
	| { status: "read"; notice: string };

type Props = {
	/** Told whether a file is being read. */
	onBusyChange: (busy: boolean) => void;
};

export function DentalPage({ onBusyChange }: Props)
{
	const [entry, setEntry] = useState(emptyEntry);
	// Something was typed or loaded, so the example must not replace it.
	const [started, setStarted] = useState(false);
	const [fictitious, setFictitious] = useState(false);
	const [confirmation, setConfirmation] = useState<QuoteConfirmation | null>(null);
	const [reading, setReading] = useState<Reading | null>(null);
	// Raised on every new file and on every reset. An answer to an older one is dropped.
	const request = useRef(0);
	// Stops the engine reading the current file.
	const stop = useRef<AbortController | null>(null);
	const invalid = confirmation?.invalid ?? [];

	const [camera, setCamera] = useState(false);
	const opening = reading?.status === "opening";
	// The camera counts too: no other screen may leave it on out of sight.
	const busy = opening || camera;

	useEffect(() =>
	{
		onBusyChange(busy);
	}, [busy, onBusyChange]);

	// The form is long, so the first value that cannot be read is brought into view.
	useEffect(() =>
	{
		const first = confirmation?.invalid[0];
		if (first !== undefined)
		{
			document.getElementById(fieldId(first.line, first.name))?.focus();
		}
	}, [confirmation]);

	// A result describes the values it was computed from, so any edit removes it.
	function change(next: QuoteEntry)
	{
		setEntry(next);
		setStarted(true);
		setConfirmation(null);
	}

	function stopReading()
	{
		request.current += 1;
		stop.current?.abort();
		stop.current = null;
	}

	function clear()
	{
		stopReading();
		setEntry(emptyEntry());
		setStarted(false);
		setFictitious(false);
		setConfirmation(null);
		setReading(null);
	}

	async function read(start: (report: (progress: QuoteProgress) => void, signal: AbortSignal) => Promise<QuoteFileReading>)
	{
		stopReading();
		const current = request.current;
		const controller = new AbortController();
		stop.current = controller;
		setReading({ status: "opening", progress: null });
		const report = (progress: QuoteProgress) =>
		{
			if (current === request.current)
			{
				setReading({ status: "opening", progress });
			}
		};
		const result = await start(report, controller.signal);
		if (current !== request.current)
		{
			return;
		}

		stop.current = null;
		if (!result.ok)
		{
			setReading({ status: "failed", message: FILE_MESSAGES[result.problem] });

			return;
		}

		change(result.entry);
		setReading({ status: "read", notice: readNotice(result.lineCount, result.pages, result.source) });
	}

	if (camera)
	{
		return (
			<CameraCapture
				onPhoto={(picture) =>
				{
					setCamera(false);
					void read((report, signal) => readQuotePicture(picture, report, signal));
				}}
				onFile={(file) =>
				{
					setCamera(false);
					void read((report, signal) => readQuoteFile(file, report, signal));
				}}
				onClose={() => setCamera(false)}
			/>
		);
	}

	return (
		<div className="quote">
			<form
				noValidate
				onSubmit={(event) =>
				{
					event.preventDefault();
					setConfirmation(confirmQuote(entry));
				}}
			>
				<h2>Devis dentaire</h2>
				<p>Lisez le PDF ou la photo du devis, ou recopiez ses valeurs, puis vérifiez. Rien n’est envoyé ni enregistré.</p>
				<p>
					Prévu pour le devis des soins et prothèses dentaires. L’orthodontie et les autres formulaires ne sont pas pris
					en charge.
				</p>
				{fictitious && (
					<p>
						<strong className="badge">Fictif</strong> Devis inventé pour la démonstration.
					</p>
				)}
				{!started && (
					<>
						<div className="actions">
							<button type="button" disabled={opening} onClick={() => setCamera(true)}>
								Photographier le devis
							</button>
						</div>
						<FileImport
							id="quote-file"
							label="Lire un devis (PDF ou photo)"
							hint={"PDF de 10 pages au plus, ou photo JPG, PNG ou WebP, jusqu’à 20\u00a0Mio. Le fichier reste sur cet appareil."}
							disabled={opening}
							onFile={(file) => void read((report, signal) => readQuoteFile(file, report, signal))}
						/>
						<div className="actions">
							<button
								type="button"
								disabled={opening}
								onClick={() =>
								{
									change(exampleQuote());
									setFictitious(true);
									setReading(null);
								}}
							>
								Remplir avec un exemple
							</button>
						</div>
					</>
				)}
				{reading?.status === "opening" && (
					<>
						<p role="status">{openingStatus(reading.progress)}</p>
						{reading.progress !== null && (
							<div className="actions">
								<progress max={1} value={reading.progress.fraction} aria-label="Progression" />
								<button
									type="button"
									onClick={() =>
									{
										stopReading();
										setReading(null);
									}}
								>
									Annuler
								</button>
							</div>
						)}
					</>
				)}
				{reading?.status === "failed" && <p role="alert">{reading.message}</p>}
				{reading?.status === "read" && <p role="status">{reading.notice}</p>}
				<QuoteFields
					entry={entry}
					invalid={invalid}
					onChange={change}
					onAddLine={() => change({ ...entry, lines: [...entry.lines, emptyLine()] })}
					onRemoveLine={(index) => change({ ...entry, lines: entry.lines.filter((_, at) => at !== index) })}
				/>
				{invalid.length > 0 && <p role="alert">Corrigez les champs signalés.</p>}
				<div className="actions sticky">
					<button type="submit">Vérifier le devis</button>
				</div>
				<div className="actions">
					<button type="button" onClick={clear}>
						Effacer ce devis
					</button>
				</div>
			</form>
			{confirmation !== null && invalid.length === 0 && <QuoteResult quote={confirmation.quote} />}
		</div>
	);
}
