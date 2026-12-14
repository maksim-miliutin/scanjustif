import { lazy, Suspense, useEffect, useMemo, useState } from "react";

import { type CareFile, parseCareFile } from "../../domain/care/file.ts";
import { filterPoints } from "../../domain/care/filter.ts";
import type { CarePoint } from "../../domain/care/points.ts";
import { type Zone, ZONES, zoneLabel } from "../../domain/care/region.ts";
import { hasWebGl2 } from "../../integrations/map/webgl.ts";
import { KIND_COLORS } from "./mapData.ts";
import { allPlacesLabel, KIND_CHOICES, placeGroups, pointTitle, resultsLine, sourcesLine } from "./text.ts";

/** The file the publication puts on the site, next to the page. */
export const CARE_FILE_PATH = "care/care-points.json";

// The map and its library are fetched when the page is first opened and the addresses are there.
const CareMap = lazy(() => import("./CareMap.tsx"));

/** How many addresses are listed at once: a phone does not draw thousands of lines. */
const PAGE_SIZE = 50;

type Loaded = { status: "loading" } | { status: "failed" } | { status: "ready"; file: CareFile };

/** What a link of another page asks the list for. A new object at each click, so that a second ask is heard like the first. */
export type CareWish = { kind: CarePoint["kind"] };

export function CarePage({ wish }: { wish: CareWish | null })
{
	const [loaded, setLoaded] = useState<Loaded>({ status: "loading" });
	const [attempt, setAttempt] = useState(0);
	const [kind, setKind] = useState<CarePoint["kind"] | null>(wish?.kind ?? null);
	const [zone, setZone] = useState<Zone>("paris");
	const [place, setPlace] = useState<string | null>(null);
	const [shown, setShown] = useState(PAGE_SIZE);

	// A link of another page asks for one kind in the whole zone: the district or commune chosen before gives way to it.
	// Taken while drawing, not after: the page opens on the kind asked, never one frame on the one before.
	const [asked, setAsked] = useState(wish);
	if (wish !== asked)
	{
		setAsked(wish);
		if (wish !== null)
		{
			setKind(wish.kind);
			setPlace(null);
			setShown(PAGE_SIZE);
		}
	}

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
	const found = useMemo(() => (loaded.status === "ready" ? filterPoints(loaded.file, { kind, zone, place }) : []), [loaded, kind, zone, place]);

	return (
		<div className="care">
			<h1 className="title">Carte des soins, Île-de-France</h1>
			<p>
				Chirurgiens-dentistes, opticiens-lunetiers, audioprothésistes, hôpitaux, cliniques et centres de santé de Paris et
				d’Île-de-France.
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
				<div className="care-layout">
					<form noValidate onSubmit={(event) => event.preventDefault()}>
						<fieldset className="kinds">
							<legend>Que cherchez-vous ?</legend>
							{[{ kind: null, label: "Tous les types" }, ...KIND_CHOICES].map((choice) => (
								<label key={choice.kind ?? "all"} className="chip">
									<input
										type="radio"
										name="care-kind"
										value={choice.kind ?? ""}
										checked={kind === choice.kind}
										onChange={() =>
										{
											setKind(choice.kind);
											setShown(PAGE_SIZE);
										}}
									/>
									{choice.kind !== null && <span className="dot" style={{ background: KIND_COLORS[choice.kind] }} aria-hidden="true" />}
									{choice.label}
								</label>
							))}
						</fieldset>
						<fieldset className="zones">
							<legend>Où ?</legend>
							{ZONES.map((each) => (
								<label key={each} className="segment">
									<input
										type="radio"
										name="care-zone"
										value={each}
										checked={zone === each}
										onChange={() =>
										{
											setZone(each);
											setPlace(null);
											setShown(PAGE_SIZE);
										}}
									/>
									{zoneLabel(each)}
								</label>
							))}
						</fieldset>
						<div className="field">
							<label htmlFor="care-place">Arrondissement ou commune</label>
							<select
								id="care-place"
								value={place ?? ""}
								onChange={(event) =>
								{
									setPlace(event.target.value === "" ? null : event.target.value);
									setShown(PAGE_SIZE);
								}}
							>
								<option value="">{allPlacesLabel(zone)}</option>
								{placeGroups(loaded.file.places, zone).map((group) =>
								{
									const options = group.places.map((each) => (
										<option key={each.code} value={each.code}>
											{each.name}
										</option>
									));

									return group.label === null ? options : <optgroup key={group.label} label={group.label}>{options}</optgroup>;
								})}
							</select>
						</div>
					</form>
					<p role="status" className="count">
						{resultsLine(found.length)}
					</p>
					{/* Beside the list on a computer, and there it stays in sight; above the list on a phone. */}
					<div className="map-slot">
						{hasWebGl2()
							? (
								<Suspense fallback={<p role="status">Chargement de la carte…</p>}>
									<CareMap points={found} />
								</Suspense>
							)
							: <p>La carte demande WebGL 2, que ce navigateur n’offre pas : la liste donne les mêmes adresses.</p>}
					</div>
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
				</div>
			)}
		</div>
	);
}
