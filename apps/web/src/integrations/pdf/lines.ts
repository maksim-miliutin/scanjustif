import type { LinePart, Point, RecognizedLine } from "../../domain/documents/types.ts";

/** The part of a PDF.js text item that places it on the page. */
export type TextPiece = {
	str: string;
	transform: readonly number[];
	/** In page units, along the writing direction. */
	width: number;
};

/** The part of a PDF.js viewport that maps page units to what is shown. */
export type PageView = {
	transform: readonly number[];
	width: number;
	height: number;
	scale: number;
};

// Positions in a frame turned with the text: "along" follows the writing, "across" goes down.
type Placed = {
	text: string;
	angle: number;
	along: number;
	end: number;
	across: number;
	size: number;
};

const MIN_USABLE_CHARACTERS = 10;

function place(piece: TextPiece, view: PageView): Placed
{
	const [va = 1, vb = 0, vc = 0, vd = 1, ve = 0, vf = 0] = view.transform;
	const [a = 1, b = 0, c = 0, d = 1, e = 0, f = 0] = piece.transform;
	const alongX = va * a + vc * b;
	const alongY = vb * a + vd * b;
	const upX = va * c + vc * d;
	const upY = vb * c + vd * d;
	const x = va * e + vc * f + ve;
	const y = vb * e + vd * f + vf;

	const angle = Math.round((Math.atan2(alongY, alongX) * 180) / Math.PI);
	const radians = (angle * Math.PI) / 180;
	const along = x * Math.cos(radians) + y * Math.sin(radians);

	return {
		text: piece.str,
		angle,
		along,
		end: along + piece.width * view.scale,
		across: y * Math.cos(radians) - x * Math.sin(radians),
		size: Math.hypot(upX, upY),
	};
}

function groupByBaseline(pieces: readonly Placed[]): Placed[][]
{
	// Level text first, then top to bottom.
	const ordered = [...pieces].sort(
		(left, right) => Math.abs(left.angle) - Math.abs(right.angle) || left.across - right.across,
	);

	const groups: Placed[][] = [];
	for (const piece of ordered)
	{
		const group = groups.at(-1);
		const first = group?.[0];
		if (
			first !== undefined &&
			first.angle === piece.angle &&
			piece.across - first.across <= 0.5 * Math.min(first.size, piece.size)
		)
		{
			group?.push(piece);
		}
		else
		{
			groups.push([piece]);
		}
	}

	return groups;
}

function joinText(pieces: readonly Placed[]): string
{
	let text = "";
	let end = Number.NEGATIVE_INFINITY;
	for (const piece of pieces)
	{
		const apart = text !== "" && piece.along - end > 0.2 * piece.size;
		text += apart ? ` ${piece.text}` : piece.text;
		end = piece.end;
	}

	return text.replace(/\s+/g, " ").trim();
}

function boxOf(pieces: readonly Placed[], view: PageView): [Point, Point, Point, Point]
{
	const start = Math.min(...pieces.map((piece) => piece.along));
	const end = Math.max(...pieces.map((piece) => piece.end));
	const top = Math.min(...pieces.map((piece) => piece.across - piece.size));
	// Descenders hang about a fifth of the size below the baseline.
	const bottom = Math.max(...pieces.map((piece) => piece.across + 0.2 * piece.size));
	const radians = ((pieces[0]?.angle ?? 0) * Math.PI) / 180;
	const within = (value: number) => Math.min(1, Math.max(0, value));
	const point = (along: number, across: number): Point => ({
		x: within((along * Math.cos(radians) - across * Math.sin(radians)) / view.width),
		y: within((along * Math.sin(radians) + across * Math.cos(radians)) / view.height),
	});

	return [point(start, top), point(end, top), point(end, bottom), point(start, bottom)];
}

/** Where each piece of a level line sits. A turned line has no left and right to give. */
function partsOf(pieces: readonly Placed[], view: PageView): LinePart[] | undefined
{
	if (pieces[0]?.angle !== 0)
	{
		return undefined;
	}

	const across = (value: number) => Math.min(1, Math.max(0, value / view.width));

	return pieces.map((piece) => ({
		text: piece.text.replace(/\s+/g, " ").trim(),
		left: across(piece.along),
		right: across(piece.end),
	}));
}

/** Rebuilds printed lines from the loose pieces a PDF stores, in the shape OCR returns. */
export function linesFromPieces(pieces: readonly TextPiece[], view: PageView): RecognizedLine[]
{
	const placed = pieces.filter((piece) => piece.str.trim() !== "").map((piece) => place(piece, view));

	return groupByBaseline(placed).map((group, index) =>
	{
		const ordered = [...group].sort((left, right) => left.along - right.along);
		const parts = partsOf(ordered, view);

		return {
			id: `line-${index + 1}`,
			text: joinText(ordered),
			polygon: boxOf(ordered, view),
			confidence: null,
			...(parts === undefined ? {} : { parts }),
		};
	});
}

/** A scan may still carry a page number or a few stray marks as text. */
export function hasUsableText(lines: readonly RecognizedLine[]): boolean
{
	const characters = lines.reduce((total, line) => total + (line.text.match(/[\p{L}\d]/gu)?.length ?? 0), 0);

	return characters >= MIN_USABLE_CHARACTERS;
}
