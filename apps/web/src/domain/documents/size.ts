import { LIMITS } from "./files.ts";

/** The largest scale, up to "wanted", that keeps a drawn page within the pixel limit. */
export function scaleWithinLimit(width: number, height: number, wanted: number): number
{
	return Math.min(wanted, Math.sqrt(LIMITS.pixels / (width * height)));
}

/** The size at which a photo is kept. Null when it has no size or is too large to open. */
export function pictureSize(width: number, height: number): { width: number; height: number } | null
{
	const pixels = width * height;
	if (!(pixels > 0) || pixels > LIMITS.sourcePixels)
	{
		return null;
	}

	const scale = scaleWithinLimit(width, height, 1);

	return { width: Math.floor(width * scale), height: Math.floor(height * scale) };
}

/**
 * The size at which a picture is read: the wanted width, larger or smaller, within the
 * pixel limit. The engine misses small figures in a picture that is too small.
 */
export function readingSize(width: number, height: number, wanted: number): { width: number; height: number }
{
	const scale = scaleWithinLimit(width, height, wanted / width);

	return { width: Math.floor(width * scale), height: Math.floor(height * scale) };
}
