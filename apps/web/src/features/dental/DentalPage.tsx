import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";

import { checkQuote } from "../../domain/dental/check.ts";
import { confirmQuote, emptyEntry, emptyLine, type QuoteEntry } from "../../domain/dental/review.ts";
import { localDay } from "../../domain/documents/dates.ts";
import { typedAny } from "../../domain/documents/entry.ts";
import { exampleQuote } from "../../examples/quote.ts";
import { CameraCapture } from "../capture/CameraCapture.tsx";
import { FileImport } from "../capture/FileImport.tsx";
import { barOf } from "../form/questions.ts";
import { useLeftFields } from "../form/useLeftFields.ts";
import { Unreadable, Waiting } from "../form/Waiting.tsx";
import { Workspace } from "../form/Workspace.tsx";
import { askedFields, fieldId } from "./marks.ts";
import { QuoteFields } from "./QuoteFields.tsx";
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
	/** Told when the person follows the link to another dentist on the care list. */
	onFindDentist: () => void;
};

function controls(entry: QuoteEntry)
{
	return [...Object.values(entry.document), ...entry.lines.flatMap((line) => Object.values(line))];
}

export function DentalPage({ onBusyChange, onFindDentist }: Props)
{
	const [entry, setEntry] = useState(emptyEntry);
	const [fictitious, setFictitious] = useState(false);
	// Values read from a file are shown only once the person has compared them with the quote.
	const [pending, setPending] = useState(false);
	const [reading, setReading] = useState<Reading | null>(null);
	const fields = useLeftFields();
	const page = useRef<HTMLDivElement>(null);
	// Raised on every new file and on every reset. An answer to an older one is dropped.
	const request = useRef(0);
	// Stops the engine reading the current file.
	const stop = useRef<AbortController | null>(null);

	// The answer follows the form: computed again at each change, from the values as they are.
	const confirmation = useMemo(() => confirmQuote(entry), [entry]);
	const today = localDay(new Date());
	const checks = useMemo(() => checkQuote(confirmation.quote, today), [confirmation, today]);
	const started = typedAny(controls(entry));
	// Values not yet compared give no answer, so no field is marked either.
	const asked = useMemo(() => (started && !pending ? askedFields(checks) : new Set<string>()), [started, pending, checks]);
	const unreadable = confirmation.invalid.filter((problem) => fields.shows(fieldId(problem.line, problem.name)));

	const [camera, setCamera] = useState(false);
	const opening = reading?.status === "opening";
	// The camera counts too: no other screen may leave it on out of sight.
	const busy = opening || camera;

	useEffect(() =>
	{
		onBusyChange(busy);
	}, [busy, onBusyChange]);

	function change(next: QuoteEntry)
	{
		setEntry(next);
	}

	// The button that confirmed the comparison is gone: the answer it opened takes the
	// focus, in the same change that draws the answer.
	const toAnswer = useRef(false);
	useLayoutEffect(() =>
	{
		if (toAnswer.current && !pending)
		{
			toAnswer.current = false;
			page.current?.querySelector<HTMLElement>(".answer h2")?.focus();
		}
	}, [pending]);

	function compared()
	{
		toAnswer.current = true;
		setPending(false);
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
		setFictitious(false);
		setPending(false);
		setReading(null);
		fields.reset();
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

		setEntry(result.entry);
		setFictitious(false);
		setPending(true);
		fields.showAll();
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

	const answer = !started ? (
		<Waiting />
	) : pending ? (
		<>
			<p className="verdict-line">
				Comparez les valeurs lues avec votre devis
				<span>La lecture d’un fichier peut se tromper. Le résultat vient une fois chaque valeur comparée.</span>
			</p>
			<p>
				<button type="button" className="main" onClick={compared}>
					J’ai comparé les valeurs
				</button>
			</p>
		</>
	) : (
		<>
			<Unreadable count={unreadable.length} />
			<QuoteResult quote={confirmation.quote} checks={checks} onFindDentist={onFindDentist} />
		</>
	);
	const bar = pending
		? { summary: "Valeurs lues à comparer", detail: "Le résultat vient après votre confirmation.", asking: false }
		: barOf(checks, started);

	return (
		<div className="quote" ref={page}>
			<Workspace {...bar} answer={answer}>
				<form noValidate onSubmit={(event) => event.preventDefault()}>
					<h2 className="title">Devis dentaire</h2>
					<p>
						Lisez le PDF ou la photo du devis, ou recopiez ses valeurs : le résultat se met à jour pendant la saisie. Rien
						n’est envoyé ni enregistré.
					</p>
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
										setPending(false);
										setReading(null);
										fields.showAll();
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
						invalid={unreadable}
						onChange={change}
						onLeave={fields.leave}
						asked={asked}
						onAddLine={() => change({ ...entry, lines: [...entry.lines, emptyLine()] })}
						onRemoveLine={(index) => change({ ...entry, lines: entry.lines.filter((_, at) => at !== index) })}
					/>
					<div className="actions">
						<button type="button" onClick={clear}>
							Effacer ce devis
						</button>
					</div>
				</form>
			</Workspace>
		</div>
	);
}
