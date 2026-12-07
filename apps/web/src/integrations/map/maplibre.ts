import { addProtocol, setWorkerUrl } from "maplibre-gl";
import workerUrl from "maplibre-gl/dist/maplibre-gl-worker.mjs?url";
import "maplibre-gl/dist/maplibre-gl.css";
import { Protocol } from "pmtiles";

export { MapLibreMap, NavigationControl, Popup } from "maplibre-gl";
export type { GeoJSONSource } from "maplibre-gl";

// The library looks for its worker next to its main file, which a build moves: the worker is served by this site.
setWorkerUrl(new URL(workerUrl, document.baseURI).href);

// The tiles come from one archive of this site, read by ranges: an address that begins with pmtiles:// is read this way.
addProtocol("pmtiles", new Protocol().tile);
