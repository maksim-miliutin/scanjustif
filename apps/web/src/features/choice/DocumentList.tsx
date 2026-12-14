import type { Ref } from "react";

import { addressOf, GROUPS, type Kind } from "./documents.ts";
import { isPlainClick } from "./click.ts";

/**
 * A drawing of each document, so that it is found at a glance: lines in the colour of the
 * document, over a lighter shape, on a tile of its tint.
 */
const SHAPES: Record<Kind, { fill: string; line: string }> = {
	dental: {
		fill: "M7.6 3.5C5.1 3.5 3.8 5.4 3.8 7.7c0 1.9.8 3.2 1.3 4.8.6 1.9.7 4.2 1.3 6.2.3 1.1.8 1.8 1.6 1.8 1 0 1.4-1.3 1.6-2.9.3-1.8.7-3.4 2.4-3.4s2.1 1.6 2.4 3.4c.2 1.6.6 2.9 1.6 2.9.8 0 1.3-.7 1.6-1.8.6-2 .7-4.3 1.3-6.2.5-1.6 1.3-2.9 1.3-4.8 0-2.3-1.3-4.2-3.8-4.2-1.8 0-2.6 1.1-4.4 1.1S9.4 3.5 7.6 3.5z",
		line: "M7.6 3.5C5.1 3.5 3.8 5.4 3.8 7.7c0 1.9.8 3.2 1.3 4.8.6 1.9.7 4.2 1.3 6.2.3 1.1.8 1.8 1.6 1.8 1 0 1.4-1.3 1.6-2.9.3-1.8.7-3.4 2.4-3.4s2.1 1.6 2.4 3.4c.2 1.6.6 2.9 1.6 2.9.8 0 1.3-.7 1.6-1.8.6-2 .7-4.3 1.3-6.2.5-1.6 1.3-2.9 1.3-4.8 0-2.3-1.3-4.2-3.8-4.2-1.8 0-2.6 1.1-4.4 1.1S9.4 3.5 7.6 3.5zM7.3 7c.7-.6 1.7-.8 2.6-.5",
	},
	optical: {
		fill: "M2.9 14.2a3.7 3.7 0 1 0 7.4 0a3.7 3.7 0 1 0-7.4 0zm10.8 0a3.7 3.7 0 1 0 7.4 0a3.7 3.7 0 1 0-7.4 0z",
		line: "M2.9 14.2a3.7 3.7 0 1 0 7.4 0a3.7 3.7 0 1 0-7.4 0zm10.8 0a3.7 3.7 0 1 0 7.4 0a3.7 3.7 0 1 0-7.4 0zm-3.4-.9c1.1-.8 2.3-.8 3.4 0M3.1 12.9 5 7.6c.3-.7.8-1.1 1.6-1.1h.8M20.9 12.9 19 7.6c-.3-.7-.8-1.1-1.6-1.1h-.8M5 13.3c.3-.6.9-1 1.6-1.1m9.2 1.1c.3-.6.9-1 1.6-1.1",
	},
	hearing: {
		fill: "M17.6 5.5c.5-.5 1.3-.5 1.8 0 1.3 1.4 2 3.1 2 4.9 0 1.9-.7 3.6-2.1 5-.5.5-1.3.5-1.8 0s-.5-1.3 0-1.8c.9-.9 1.4-2 1.4-3.2s-.5-2.3-1.3-3.1c-.5-.5-.5-1.3 0-1.8z",
		line: "M4.6 9.8a5.6 5.6 0 0 1 11.2 0c0 2.5-1.1 3.8-2.3 4.9-.9.8-1.4 1.6-1.7 2.8-.4 1.7-1.6 2.8-3.1 2.8-1.6 0-2.9-1.3-2.9-2.9M7.6 9.8c0-1.4 1.2-2.6 2.6-2.6s2.6 1.2 2.6 2.6M17.6 5.5c.5-.5 1.3-.5 1.8 0 1.3 1.4 2 3.1 2 4.9 0 1.9-.7 3.6-2.1 5-.5.5-1.3.5-1.8 0s-.5-1.3 0-1.8c.9-.9 1.4-2 1.4-3.2s-.5-2.3-1.3-3.1c-.5-.5-.5-1.3 0-1.8z",
	},
	invoice: {
		fill: "M6.7 2.8h7.1l4.7 4.7v12.2c0 .8-.7 1.5-1.5 1.5H6.7c-.8 0-1.5-.7-1.5-1.5V4.3c0-.8.7-1.5 1.5-1.5z",
		line: "M6.7 2.8h7.1l4.7 4.7v12.2c0 .8-.7 1.5-1.5 1.5H6.7c-.8 0-1.5-.7-1.5-1.5V4.3c0-.8.7-1.5 1.5-1.5zm7.1 0v3.7c0 .6.4 1 1 1h3.7M11.85 8.4v4.8M9.45 10.8h4.8M8.8 16.3h6.2M8.8 18.6h3.8",
	},
	care: {
		fill: "M12 21.2s-6.3-5.7-6.3-10.6a6.3 6.3 0 0 1 12.6 0c0 4.9-6.3 10.6-6.3 10.6z",
		line: "M12 21.2s-6.3-5.7-6.3-10.6a6.3 6.3 0 0 1 12.6 0c0 4.9-6.3 10.6-6.3 10.6zM12 8.3a2.3 2.3 0 1 0 0 4.6 2.3 2.3 0 0 0 0-4.6z",
	},
	receipt: {
		fill: "M6 2.8h12v18.4l-2-1.4-2 1.4-2-1.4-2 1.4-2-1.4-2 1.4z",
		line: "M6 2.8h12v18.4l-2-1.4-2 1.4-2-1.4-2 1.4-2-1.4-2 1.4zM9 7.2h6M9 10.7h6M9 14.6h2.6m2.2 0H15",
	},
};

type Props = {
	heading: Ref<HTMLHeadingElement>;
	/** Opens a document without loading the page, so that the back button returns to the list. */
	onOpen: (kind: Kind) => void;
};

/** The first screen: what the site can check, by kind of document. */
export function DocumentList({ heading, onOpen }: Props)
{
	return (
		<section className="choice" aria-labelledby="choice-title">
			<h1 id="choice-title" ref={heading} tabIndex={-1}>
				Que voulez-vous vérifier ?
			</h1>
			<p className="lede">Saisissez ou photographiez votre document : ScanJustif dit ce qui se vérifie et quelles questions poser.</p>
			{GROUPS.map((group) => (
				<section key={group.name} aria-label={group.name}>
					<h3>{group.name}</h3>
					<ul>
						{group.documents.map((document) => (
							<li key={document.kind} data-document={document.kind}>
								<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
									<path className="fill" d={SHAPES[document.kind].fill} />
									<path d={SHAPES[document.kind].line} />
								</svg>
								<a
									href={addressOf(document.kind, import.meta.env.BASE_URL)}
									aria-describedby={`about-${document.kind}`}
									onClick={(event) =>
									{
										if (isPlainClick(event))
										{
											event.preventDefault();
											onOpen(document.kind);
										}
									}}
								>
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
