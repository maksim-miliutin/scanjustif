import { useEffect, useMemo, useRef, useState } from "react";

import { MAX_CROP, setCrop, turn, UNCHANGED, type Adjustment, type Side } from "../../domain/documents/adjust.ts";
import { preparePicture } from "../../integrations/image/prepare.ts";
import type { OcrProgress } from "../../integrations/ocr/reader.ts";
import { PagePicture } from "../review/PagePicture.tsx";
import type { SourcePage } from "./openDocument.ts";
import { READING_MESSAGES, type ReadingProblem } from "./text.ts";

type Props = {
	page: SourcePage;
	pageCount: number;
	/** Another page is being prepared. */
	busy: boolean;
	/** Set while the picture is being read. */
	reading: OcrProgress | null;
	problem: ReadingProblem | null;
	onChoosePage: (number: number) => void;
	/** Both receive the picture as shown, turned and cut as the user asked. */
	onRead: (picture: HTMLCanvasElement) => void;
	onType: (picture: HTMLCanvasElement) => void;
	onCancelReading: () => void;
	/** Offered when the document is a photo taken here. */
	onRetake: (() => void) | null;
	onClear: () => void;
};

const CROP_LABELS: readonly (readonly [Side, string])[] = [
	["top", "Rogner en haut"],
	["bottom", "Rogner en bas"],
	["left", "Rogner à gauche"],
	["right", "Rogner à droite"],
];

export function DocumentPreview(props: Props)
{
	const { page, pageCount, busy, reading, problem } = props;
	const title = useRef<HTMLHeadingElement>(null);
	const readButton = useRef<HTMLButtonElement>(null);
	const cancelButton = useRef<HTMLButtonElement>(null);
	const wasReading = useRef(false);
	// An adjustment belongs to the page it was made on.
	const [change, setChange] = useState({ page: page.number, adjustment: UNCHANGED });
	const adjustment = change.page === page.number ? change.adjustment : UNCHANGED;
	const picture = useMemo(() => preparePicture(page.picture, adjustment), [page.picture, adjustment]);
	// Only a page without stored text is read from its picture, so only it can be adjusted.
	const scanned = page.text === null;
	const locked = busy || reading !== null;

	useEffect(() => title.current?.focus(), []);

	// The button that had the focus is disabled or gone, so the focus follows the action.
	useEffect(() =>
	{
		if (reading !== null && !wasReading.current)
		{
			cancelButton.current?.focus();
		}
		else if (reading === null && wasReading.current)
		{
			readButton.current?.focus();
		}

		wasReading.current = reading !== null;
	}, [reading]);

	function adjust(next: Adjustment)
	{
		setChange({ page: page.number, adjustment: next });
	}

	let status = busy ? "Préparation de la page…" : "";
	if (reading !== null)
	{
		status = reading.stage === "loading" ? "Chargement du moteur de lecture…" : "Lecture du texte sur cet appareil…";
	}

	return (
		<section className="preview" aria-labelledby="preview-title">
			<h2 id="preview-title" ref={title} tabIndex={-1}>
				Aperçu du document
			</h2>
			{pageCount > 1 && (
				<p>
					<label htmlFor="page-number">Page à lire</label>
					<select
						id="page-number"
						value={page.number}
						disabled={locked}
						onChange={(event) => props.onChoosePage(Number(event.target.value))}
					>
						{Array.from({ length: pageCount }, (_, index) => (
							<option key={index} value={index + 1}>
								Page {index + 1} sur {pageCount}
							</option>
						))}
					</select>
				</p>
			)}
			{scanned && (
				<p>
					Cette page ne contient pas de texte enregistré&nbsp;: il sera reconnu sur l’image, sur cet appareil. Comparez
					ensuite chaque valeur avec le document.
				</p>
			)}
			<div className="actions sticky">
				<button type="button" ref={readButton} disabled={locked} onClick={() => props.onRead(picture)}>
					Lecture sur cet appareil
				</button>
				<button type="button" disabled={busy} onClick={() => props.onType(picture)}>
					Saisir les informations
				</button>
			</div>
			<p role="status">{status}</p>
			{reading !== null && (
				<div className="actions">
					<progress max={1} value={reading.fraction} aria-label="Progression" />
					<button type="button" ref={cancelButton} onClick={props.onCancelReading}>
						Annuler
					</button>
				</div>
			)}
			{problem !== null && <p role="alert">{READING_MESSAGES[problem]}</p>}
			<div className="actions">
				{props.onRetake !== null && (
					<button type="button" onClick={props.onRetake}>
						Reprendre la photo
					</button>
				)}
				<button type="button" onClick={props.onClear}>
					Effacer ce document
				</button>
			</div>
			{scanned && (
				<div className="actions">
					<button type="button" disabled={locked} onClick={() => adjust(turn(adjustment, "left"))}>
						Tourner à gauche
					</button>
					<button type="button" disabled={locked} onClick={() => adjust(turn(adjustment, "right"))}>
						Tourner à droite
					</button>
				</div>
			)}
			<PagePicture picture={picture} />
			{scanned && (
				<details>
					<summary>Rogner l’image</summary>
					{CROP_LABELS.map(([side, label]) => (
						<p key={side}>
							<label htmlFor={`crop-${side}`}>{label}</label>
							<input
								id={`crop-${side}`}
								type="range"
								min={0}
								max={MAX_CROP}
								value={adjustment.crop[side]}
								aria-valuetext={`${adjustment.crop[side]} %`}
								disabled={locked}
								onChange={(event) =>
									adjust({ ...adjustment, crop: setCrop(adjustment.crop, side, Number(event.target.value)) })
								}
							/>
						</p>
					))}
					<button type="button" disabled={locked} onClick={() => adjust(UNCHANGED)}>
						Image entière
					</button>
				</details>
			)}
		</section>
	);
}
