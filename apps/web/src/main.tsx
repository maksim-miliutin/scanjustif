import { StrictMode } from "react";
import { createRoot, hydrateRoot } from "react-dom/client";

import { App } from "./App.tsx";
import { addressOf, kindOfOldHash, kindOfPath } from "./features/choice/documents.ts";
import "./styles.css";

const container = document.getElementById("root");
if (container === null)
{
	throw new Error("Missing #root element");
}

const base = import.meta.env.BASE_URL;
// A link made before the documents had addresses of their own ends in #devis-dentaire: it opens
// that document, under its new address.
const older = kindOfOldHash(window.location.hash);
if (older !== null)
{
	window.history.replaceState(null, "", addressOf(older, base));
}

const kind = older ?? kindOfPath(window.location.pathname, base);
const app = (
	<StrictMode>
		<App initialKind={kind} />
	</StrictMode>
);
// Each address holds its page drawn at build (scripts/prerender.ts), which names it: the browser
// takes it over as it is. Any other page is drawn anew: the list under an older link, the page
// a server sends for an address it does not know, the empty one of the development server.
if (container.dataset["page"] === (kind ?? "list"))
{
	hydrateRoot(container, app);
}
else
{
	container.replaceChildren();
	createRoot(container).render(app);
}
