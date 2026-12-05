import type { Ref } from "react";

import { GROUPS, type Kind } from "./documents.ts";

/** A drawing of each document, so that it is found at a glance. Lines only, in the colour of the text. */
const SHAPES: Record<Kind, string> = {
	dental: "M8 3.5c-2.5 0-4 1.8-4 4.3 0 2.1.9 3.6 1.4 5.3.6 2 .7 4.4 1.3 6.4.3 1 .8 1.5 1.3 1.5.9 0 1.2-1.2 1.5-2.8.3-1.6.7-3.4 1.8-3.4h1.4c1.1 0 1.5 1.8 1.8 3.4.3 1.6.6 2.8 1.5 2.8.5 0 1-.5 1.3-1.5.6-2 .7-4.4 1.3-6.4.5-1.7 1.4-3.2 1.4-5.3 0-2.5-1.5-4.3-4-4.3-1.7 0-2.6 1-4 1s-2.3-1-4-1z",
	optical: "M3 14a3.5 3.5 0 1 0 7 0a3.5 3.5 0 1 0-7 0zm11 0a3.5 3.5 0 1 0 7 0a3.5 3.5 0 1 0-7 0zm-4-.5c1.2-.9 2.8-.9 4 0M3.2 13 5 7.5h1.5M20.8 13 19 7.5h-1.5",
	hearing: "M5.2 9.8a5.6 5.6 0 0 1 11.2 0c0 2.5-1.1 3.8-2.3 4.9-.9.8-1.4 1.6-1.7 2.8-.4 1.7-1.6 2.8-3.1 2.8-1.6 0-2.9-1.3-2.9-2.9M8.2 9.8c0-1.4 1.2-2.6 2.6-2.6 1.4 0 2.6 1.2 2.6 2.6M18.6 6.2c1 1.1 1.6 2.6 1.6 4.2 0 1.7-.6 3.2-1.7 4.3",
	invoice: "M6.5 3h11A1.5 1.5 0 0 1 19 4.5v15a1.5 1.5 0 0 1-1.5 1.5h-11A1.5 1.5 0 0 1 5 19.5v-15A1.5 1.5 0 0 1 6.5 3zM12 7v6m-3-3h6m-6 6.5h6",
	receipt: "M6 3h12v18l-2-1.5-2 1.5-2-1.5-2 1.5-2-1.5-2 1.5zm3 5h6m-6 4h6m-6 4h3",
};

/** The first screen: what the site can check, by kind of document. */
export function DocumentList({ heading }: { heading: Ref<HTMLHeadingElement> })
{
	return (
		<section className="choice" aria-labelledby="choice-title">
			<h2 id="choice-title" ref={heading} tabIndex={-1}>
				Que voulez-vous vérifier ?
			</h2>
			{GROUPS.map((group) => (
				<section key={group.name} aria-label={group.name}>
					<h3>{group.name}</h3>
					<ul>
						{group.documents.map((document) => (
							<li key={document.kind}>
								<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
									<path d={SHAPES[document.kind]} />
								</svg>
								<a href={document.hash} aria-describedby={`about-${document.kind}`}>
									{document.title}
								</a>
								<p id={`about-${document.kind}`}>{document.about}</p>
							</li>
						))}
					</ul>
				</section>
			))}
		</section>
	);
}
