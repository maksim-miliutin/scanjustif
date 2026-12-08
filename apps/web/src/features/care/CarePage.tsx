import { lazy, Suspense, useEffect, useMemo, useState } from "react";

import { type CareFile, parseCareFile } from "../../domain/care/file.ts";
import { filterPoints } from "../../domain/care/filter.ts";
import type { CarePoint } from "../../domain/care/points.ts";
import { hasWebGl2 } from "../../integrations/map/webgl.ts";
import { districtName, KIND_CHOICES, pointTitle, resultsLine, sourcesLine } from "./text.ts";

/** The file the publication puts on the site, next to the page. */
export const CARE_FILE_PATH = "care/care-points.json";

// The map and its library are fetched when the page is first opened and the addresses are there.
const CareMap = lazy(() => import("./CareMap.tsx"));

/** How many addresses are listed at once: a phone does not draw thousands of lines. */
const PAGE_SIZE = 50;

const DISTRICTS = Array.from({ length: 20 }, (_, index) => index + 1);

type Loaded = { status: "loading" } | { status: "failed" } | { status: "ready"; file: CareFile };

/** What a link of another page asks the list for. A new object at each click, so that a second ask is heard like the first. */
export type CareWish = { kind: CarePoint["kind"] };

function kindOf(value: string): CarePoint["kind"] | null
{
	return KIND_CHOICES.find((choice) => choice.kind === value)?.kind ?? null;
}

export function CarePage({ wish }: { wish: CareWish | null })
{
	const [loaded, setLoaded] = useState<Loaded>({ status: "loading" });
	const [attempt, setAttempt] = useState(0);
	const [kind, setKind] = useState<CarePoint["kind"] | null>(wish?.kind ?? null);
	const [district, setDistrict] = useState<number | null>(null);
	const [shown, setShown] = useState(PAGE_SIZE);

	// A link of another page asks for one kind in all of Paris: what was chosen before gives way to it.
	useEffect(() =>
	{
		if (wish !== null)
		{
			setKind(wish.kind);
			setDistrict(null);
			setShown(PAGE_SIZE);
		}
	}, [wish]);

	useEffect(() =>
	{
		const stop = new AbortController();
		setLoaded({ status: "loading" });
		fetch(`${import.meta.env.BASE_URL}${CARE_FILE_PATH}`, { signal: stop.signal })
			.then((response) =>
			{
				if (!response.ok)
				{
					throw new Error(`The care points file answered ${response.status}`);
				}

				return response.json() as Promise<unknown>;
			})
			.then((json) => setLoaded({ status: "ready", file: parseCareFile(json) }))
			.catch(() =>
			{
				if (!stop.signal.aborted)
				{
					setLoaded({ status: "failed" });
				}
			});

		return () => stop.abort();
	}, [attempt]);

	// The same array until the choice changes: the map moves to the points of a new one only.
	const found = useMemo(() => (loaded.status === "ready" ? filterPoints(loaded.file.points, { kind, district }) : []), [loaded, kind, district]);

	return (
		<div className="care">
			<h2>Carte des soins, Paris</h2>
			<p>
				Chirurgiens-dentistes, opticiens-lunetiers, audioprothésistes, hôpitaux, cliniques et centres de santé de Paris.
				Les adresses viennent d’annuaires publics, sans le nom d’aucun professionnel. La liste n’est ni un classement ni une
				recommandation. Rien n’est envoyé : votre choix reste sur cet appareil.
			</p>
			{loaded.status === "loading" && <p role="status">Chargement des adresses…</p>}
			{loaded.status === "failed" && (
				<div role="alert">
					<p>Les adresses ne sont pas disponibles pour le moment.</p>
					<div className="actions">
						<button type="button" onClick={() => setAttempt(attempt + 1)}>
							Réessayer
						</button>
					</div>
				</div>
			)}
			{loaded.status === "ready" && (
				<>
					<form noValidate onSubmit={(event) => event.preventDefault()}>
						<div className="field">
							<label htmlFor="care-kind">Que cherchez-vous ?</label>
							<select
								id="care-kind"
								value={kind ?? ""}
								onChange={(event) =>
								{
									setKind(kindOf(event.target.value));
									setShown(PAGE_SIZE);
								}}
							>
								<option value="">Tous les types</option>
								{KIND_CHOICES.map((choice) => (
									<option key={choice.kind} value={choice.kind}>
										{choice.label}
									</option>
								))}
							</select>
						</div>
						<div className="field">
							<label htmlFor="care-district">Où ?</label>
							<select
								id="care-district"
								value={district ?? ""}
								onChange={(event) =>
								{
									setDistrict(event.target.value === "" ? null : Number(event.target.value));
									setShown(PAGE_SIZE);
								}}
							>
								<option value="">Tous les arrondissements</option>
								{DISTRICTS.map((each) => (
									<option key={each} value={each}>
										{districtName(each)}
									</option>
								))}
							</select>
						</div>
					</form>
					<p role="status" className="count">
						{resultsLine(found.length)}
					</p>
					{hasWebGl2()
						? (
							<Suspense fallback={<p role="status">Chargement de la carte…</p>}>
								<CareMap points={found} />
							</Suspense>
						)
						: <p>La carte demande WebGL 2, que ce navigateur n’offre pas : la liste donne les mêmes adresses.</p>}
					{found.length > 0 && (
						<ul className="places" aria-label="Adresses">
							{found.slice(0, shown).map((point, index) => (
								<li key={index}>
									<strong>{pointTitle(point)}</strong>
									{"category" in point && <span>{point.category}</span>}
									<span>{point.address}</span>
								</li>
							))}
						</ul>
					)}
					{found.length > shown && (
						<div className="actions">
							<button type="button" onClick={() => setShown(shown + PAGE_SIZE)}>
								Afficher les {Math.min(PAGE_SIZE, found.length - shown)} suivantes
							</button>
						</div>
					)}
					<p className="sources">{sourcesLine(loaded.file.sources)}</p>
				</>
			)}
		</div>
	);
}
