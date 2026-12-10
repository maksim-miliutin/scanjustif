import { useEffect, useRef, useState } from "react";

import { boxOf } from "../../domain/care/area.ts";
import type { CarePoint } from "../../domain/care/points.ts";
import { MAP_MIN_ZOOM, ZONE_BOXES } from "../../domain/care/region.ts";
import { type GeoJSONSource, MapLibreMap, NavigationControl, Popup } from "../../integrations/map/maplibre.ts";
import { type CareFeature, careFeatures, KIND_COLORS } from "./mapData.ts";
import { careStyle, type MapFiles } from "./mapStyle.ts";
import { KIND_CHOICES, resultsLine } from "./text.ts";

const REGION = ZONE_BOXES["ile-de-france"];
const BOUNDS: [[number, number], [number, number]] = [[REGION.west, REGION.south], [REGION.east, REGION.north]];

/** The archive of tiles and the folder of glyphs, next to the file of the points; the publication puts them there. */
const TILES_PATH = "care/region.pmtiles";
const GLYPHS_PATH = "care/fonts/";

/** The files of the map as addresses of this site. The braces of the glyphs are for the map to fill, so they are added after the address is made. */
function mapFiles(): MapFiles
{
	const address = (path: string) => new URL(`${import.meta.env.BASE_URL}${path}`, document.baseURI).href;

	return { tiles: address(TILES_PATH), glyphs: `${address(GLYPHS_PATH)}{fontstack}/{range}.pbf` };
}

/** The words of the map, which come in English. */
const FRENCH = {
	"Map.Title": "Carte de Paris",
	"AttributionControl.ToggleAttribution": "Afficher les crédits",
	"NavigationControl.ZoomIn": "Zoom avant",
	"NavigationControl.ZoomOut": "Zoom arrière",
	"Popup.Close": "Fermer",
	"CooperativeGesturesHandler.WindowsHelpText": "Ctrl + molette pour zoomer sur la carte",
	"CooperativeGesturesHandler.MacHelpText": "⌘ + molette pour zoomer sur la carte",
	"CooperativeGesturesHandler.MobileHelpText": "Utilisez deux doigts pour déplacer la carte",
};

/** What a tap on a point tells, written as text so that a name can hold no markup. */
function popupContent({ title, address, category }: CareFeature["properties"]): HTMLElement
{
	const content = document.createElement("div");
	const heading = document.createElement("strong");
	heading.textContent = title;
	content.append(heading);
	for (const line of [category, address])
	{
		if (line !== "")
		{
			const paragraph = document.createElement("span");
			paragraph.textContent = line;
			content.append(paragraph);
		}
	}

	return content;
}

type State = "loading" | "ready" | "failed";

/** The addresses found, drawn on a map of Paris, with the key to their colours. */
export default function CareMap({ points }: { points: readonly CarePoint[] })
{
	const frame = useRef<HTMLDivElement>(null);
	const view = useRef<MapLibreMap | null>(null);
	const popup = useRef<Popup | null>(null);
	const [state, setState] = useState<State>("loading");
	// Whether the archive of tiles could not be read: the points are still drawn, on a plain sheet.
	const [bare, setBare] = useState(false);
	// How many addresses the map has drawn: said once it is done, so that a reader of the page knows when it is.
	const [drawn, setDrawn] = useState<number | null>(null);

	useEffect(() =>
	{
		const container = frame.current;
		if (container === null)
		{
			return undefined;
		}

		let map: MapLibreMap;
		try
		{
			map = new MapLibreMap({
				container,
				style: careStyle(mapFiles()),
				bounds: [[ZONE_BOXES.paris.west, ZONE_BOXES.paris.south], [ZONE_BOXES.paris.east, ZONE_BOXES.paris.north]],
				maxBounds: BOUNDS,
				minZoom: MAP_MIN_ZOOM,
				maxZoom: 18,
				// A finger or the wheel over the map still scrolls the page: two fingers or Ctrl move the map.
				cooperativeGestures: true,
				dragRotate: false,
				pitchWithRotate: false,
				touchPitch: false,
				locale: FRENCH,
				// The credit of OpenStreetMap is on the screen, not behind a button.
				attributionControl: { compact: false },
			});
		}
		catch
		{
			setState("failed");

			return undefined;
		}

		map.touchZoomRotate.disableRotation();
		map.keyboard.disableRotation();
		map.addControl(new NavigationControl({ showCompass: false }), "top-right");
		const note = new Popup({ maxWidth: "16rem" });
		popup.current = note;
		map.on("click", "care", (event) =>
		{
			const feature = event.features?.[0];
			if (feature?.geometry.type === "Point")
			{
				const [lon, lat] = feature.geometry.coordinates;
				note.setLngLat([lon!, lat!]).setDOMContent(popupContent(feature.properties as CareFeature["properties"])).addTo(map);
			}
		});
		map.on("mouseenter", "care", () =>
		{
			map.getCanvas().style.cursor = "pointer";
		});
		map.on("mouseleave", "care", () =>
		{
			map.getCanvas().style.cursor = "";
		});
		map.on("load", () => setState("ready"));
		// A glyph that this site does not serve (another script than the Latin) is not an error of the map; the archive is.
		map.on("error", (event) =>
		{
			// The library adds the source of an error to the event, and its type does not say so.
			if ((event as { sourceId?: string }).sourceId === "basemap")
			{
				setBare(true);
			}
		});
		view.current = map;

		return () =>
		{
			map.remove();
			view.current = null;
			popup.current = null;
		};
	}, []);

	// A new choice replaces the points and brings them into view.
	useEffect(() =>
	{
		const map = view.current;
		const source = map?.getSource("care") as GeoJSONSource | undefined;
		if (map === null || source === undefined || state !== "ready")
		{
			return;
		}

		popup.current?.remove();
		let replaced = false;
		source.setData(careFeatures(points));
		const box = boxOf(points);
		if (box !== null)
		{
			map.fitBounds([[box.west, box.south], [box.east, box.north]], { padding: 48, maxZoom: 15, duration: 0 });
		}

		map.once("idle", () =>
		{
			if (!replaced)
			{
				setDrawn(points.length);
			}
		});

		return () =>
		{
			replaced = true;
		};
	}, [points, state]);

	return (
		<section className="care-map" aria-label={drawn === null ? "Carte des adresses" : `Carte des adresses, ${resultsLine(drawn)}`}>
			<div className="frame">
				<div className="canvas" ref={frame} />
				{state === "loading" && <p className="note" role="status">Chargement de la carte…</p>}
				{state === "failed" && <p className="note" role="alert">La carte ne peut pas s’afficher ici. La liste donne les mêmes adresses.</p>}
			</div>
			<ul className="legend">
				{KIND_CHOICES.map((choice) => (
					<li key={choice.kind}>
						<span className="swatch" style={{ background: KIND_COLORS[choice.kind] }} aria-hidden="true" />
						{choice.label}
					</li>
				))}
			</ul>
			<p className="size">Un cercle plus grand : plusieurs professionnels à la même adresse.</p>
			{bare && <p className="size" role="status">Le fond de carte n’est pas disponible : les adresses restent affichées.</p>}
		</section>
	);
}
