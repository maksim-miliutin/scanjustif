import { StrictMode } from "react";
import { renderToString } from "react-dom/server";

import { App } from "./App.tsx";
import type { Kind } from "./features/choice/documents.ts";

/** The markup of a page, drawn at build without a browser (scripts/prerender.ts). */
export function render(kind: Kind | null): string
{
	return renderToString(
		<StrictMode>
			<App initialKind={kind} />
		</StrictMode>,
	);
}
