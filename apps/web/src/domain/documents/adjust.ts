export type Side = "top" | "right" | "bottom" | "left";

/** Shares cut from each side, in percent of the picture as it is shown after turning. */
export type Crop = Readonly<Record<Side, number>>;

export type Adjustment = {
	/** Quarter turns clockwise. */
	turns: 0 | 1 | 2 | 3;
	crop: Crop;
};

export type DrawPlan = {
	width: number;
	height: number;
	/** Canvas transform from source pixels to prepared pixels. */
	matrix: [number, number, number, number, number, number];
};

export const UNCHANGED: Adjustment = { turns: 0, crop: { top: 0, right: 0, bottom: 0, left: 0 } };

/** What opposite sides may cut together. */
export const MAX_CROP = 90;

const OPPOSITE: Record<Side, Side> = { top: "bottom", right: "left", bottom: "top", left: "right" };

export function setCrop(crop: Crop, side: Side, value: number): Crop
{
	const cut = Number.isFinite(value) ? Math.min(MAX_CROP, Math.max(0, value)) : 0;
	const opposite = OPPOSITE[side];

	return { ...crop, [side]: cut, [opposite]: Math.min(crop[opposite], MAX_CROP - cut) };
}

export function turn({ turns, crop }: Adjustment, direction: "left" | "right"): Adjustment
{
	const { top, right, bottom, left } = crop;

	return direction === "right"
		? { turns: ((turns + 1) % 4) as Adjustment["turns"], crop: { top: left, right: top, bottom: right, left: bottom } }
		: { turns: ((turns + 3) % 4) as Adjustment["turns"], crop: { top: right, right: bottom, bottom: left, left: top } };
}

export function drawPlan(width: number, height: number, { turns, crop }: Adjustment): DrawPlan
{
	const sideways = turns % 2 === 1;
	const shownWidth = sideways ? height : width;
	const shownHeight = sideways ? width : height;
	const cutX = Math.round((shownWidth * crop.left) / 100);
	const cutY = Math.round((shownHeight * crop.top) / 100);
	const kept = (size: number, cut: number) => Math.max(1, Math.round((size * (100 - cut)) / 100));

	const turned: Record<Adjustment["turns"], DrawPlan["matrix"]> = {
		0: [1, 0, 0, 1, 0, 0],
		1: [0, 1, -1, 0, height, 0],
		2: [-1, 0, 0, -1, width, height],
		3: [0, -1, 1, 0, 0, width],
	};
	const [a, b, c, d, e, f] = turned[turns];

	return {
		width: kept(shownWidth, crop.left + crop.right),
		height: kept(shownHeight, crop.top + crop.bottom),
		matrix: [a, b, c, d, e - cutX, f - cutY],
	};
}
