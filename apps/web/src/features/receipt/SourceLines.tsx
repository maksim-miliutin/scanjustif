import { useEffect, useRef } from "react";

import type { RecognizedLine } from "../../domain/documents/types.ts";

type Props = {
	lines: readonly RecognizedLine[];
	/** A new object on every request, so that asking twice moves focus twice. */
	highlighted: { lineIds: readonly string[] };
	takesFocus: boolean;
};

export function SourceLines({ lines, highlighted, takesFocus }: Props)
{
	const target = useRef<HTMLLIElement>(null);
	useEffect(() =>
	{
		if (takesFocus)
		{
			target.current?.focus();
		}
	}, [highlighted, takesFocus]);

	return (
		<section aria-labelledby="source-title">
			<h2 id="source-title">Texte du document</h2>
			<ol>
				{lines.map((line) => (
					<li
						key={line.id}
						ref={line.id === highlighted.lineIds[0] ? target : undefined}
						tabIndex={-1}
						aria-current={highlighted.lineIds.includes(line.id) ? "true" : undefined}
					>
						{line.text}
					</li>
				))}
			</ol>
		</section>
	);
}
