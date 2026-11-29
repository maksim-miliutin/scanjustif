import { useEffect, useRef, useState } from "react";

import type { RecognizedLine } from "../../domain/documents/types.ts";

type Props = {
	picture: HTMLCanvasElement;
	/** Lines read from this picture. A line without a box cannot be outlined. */
	lines?: readonly RecognizedLine[];
	/** What the user asked to see. A new object on every request. */
	highlighted?: { lineIds: readonly string[] };
};

const NOTHING = { lineIds: [] };

export function PagePicture({ picture, lines = [], highlighted = NOTHING }: Props)
{
	const canvas = useRef<HTMLCanvasElement>(null);
	const frame = useRef<HTMLDivElement>(null);
	const outline = useRef<SVGPolygonElement>(null);
	const [enlarged, setEnlarged] = useState(false);
	const outlined = lines.filter((line) => line.polygon !== null && highlighted.lineIds.includes(line.id));

	useEffect(() =>
	{
		const target = canvas.current;
		if (target !== null)
		{
			target.width = picture.width;
			target.height = picture.height;
			target.getContext("2d")?.drawImage(picture, 0, 0);
		}
	}, [picture]);

	useEffect(() =>
	{
		if (outline.current !== null)
		{
			frame.current?.focus({ preventScroll: true });
			outline.current.scrollIntoView({ block: "nearest", inline: "nearest" });
		}
	}, [highlighted]);

	return (
		<div className="picture">
			<button type="button" aria-pressed={enlarged} onClick={() => setEnlarged(!enlarged)}>
				Agrandir
			</button>
			{outlined.length > 0 && (
				<p id="outlined-lines">Ligne encadrée&nbsp;: {outlined.map((line) => line.text).join(", ")}</p>
			)}
			<div
				ref={frame}
				className="scroller"
				tabIndex={0}
				role="group"
				aria-label="Image du document"
				aria-describedby={outlined.length > 0 ? "outlined-lines" : undefined}
			>
				<div className={enlarged ? "sheet enlarged" : "sheet"}>
					<canvas ref={canvas} />
					<svg viewBox="0 0 1 1" preserveAspectRatio="none" aria-hidden="true">
						{outlined.map((line, index) => (
							<polygon
								key={line.id}
								ref={index === 0 ? outline : undefined}
								points={line.polygon?.map(({ x, y }) => `${x},${y}`).join(" ")}
							/>
						))}
					</svg>
				</div>
			</div>
		</div>
	);
}
