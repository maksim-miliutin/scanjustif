import { StrictMode } from "react";
import { createRoot } from "react-dom/client";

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

createRoot(container).render(
	<StrictMode>
		<App initialKind={older ?? kindOfPath(window.location.pathname, base)} />
	</StrictMode>,
);
