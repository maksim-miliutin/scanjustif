import { useEffect, useRef } from "react";

import { PagePicture } from "../review/PagePicture.tsx";
import type { SourcePage } from "./openDocument.ts";

type Props = {
	page: SourcePage;
	pageCount: number;
	/** Another page is being prepared. */
	busy: boolean;
	onChoosePage: (number: number) => void;
	onRead: () => void;
	onType: () => void;
	/** Offered when the document is a photo taken here. */
	onRetake: (() => void) | null;
	onClear: () => void;
};

export function DocumentPreview(props: Props)
{
	const { page, pageCount, busy, onChoosePage, onRead, onType, onRetake, onClear } = props;
	const title = useRef<HTMLHeadingElement>(null);
	useEffect(() => title.current?.focus(), []);

	return (
		<section aria-labelledby="preview-title">
			<h2 id="preview-title" ref={title} tabIndex={-1}>
				Aperçu du document
			</h2>
			{pageCount > 1 && (
				<p>
					<label htmlFor="page-number">Page à lire</label>
					<select
						id="page-number"
						value={page.number}
						disabled={busy}
						onChange={(event) => onChoosePage(Number(event.target.value))}
					>
						{Array.from({ length: pageCount }, (_, index) => (
							<option key={index} value={index + 1}>
								Page {index + 1} sur {pageCount}
							</option>
						))}
					</select>
				</p>
			)}
			{page.text === null && (
				<p>
					Aucun texte à lire sur cette page. La reconnaissance de texte n’est pas encore disponible&nbsp;: saisissez
					les informations en regardant l’image.
				</p>
			)}
			<div className="actions sticky">
				{page.text !== null && (
					<button type="button" disabled={busy} onClick={onRead}>
						Lire ce document
					</button>
				)}
				<button type="button" disabled={busy} onClick={onType}>
					Saisir les informations
				</button>
			</div>
			<div className="actions">
				{onRetake !== null && (
					<button type="button" onClick={onRetake}>
						Reprendre la photo
					</button>
				)}
				<button type="button" onClick={onClear}>
					Effacer ce document
				</button>
			</div>
			<p role="status">{busy ? "Préparation de la page…" : ""}</p>
			<PagePicture picture={page.picture} />
		</section>
	);
}
