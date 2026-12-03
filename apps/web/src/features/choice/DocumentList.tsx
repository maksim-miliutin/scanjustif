import type { Ref } from "react";

import { GROUPS } from "./documents.ts";

/** The first screen: what the site can check, by kind of document. */
export function DocumentList({ heading }: { heading: Ref<HTMLHeadingElement> })
{
	return (
		<section className="choice" aria-labelledby="choice-title">
			<h2 id="choice-title" ref={heading} tabIndex={-1}>
				Que voulez-vous vérifier ?
			</h2>
			{GROUPS.map((group) => (
				<section key={group.name} aria-label={group.name}>
					<h3>{group.name}</h3>
					<ul>
						{group.documents.map((document) => (
							<li key={document.kind}>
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
