/** The picture drawn at another size, smoothly. The same picture when the size is its own. */
export function resizePicture(source: HTMLCanvasElement, width: number, height: number): HTMLCanvasElement
{
	if (width === source.width && height === source.height)
	{
		return source;
	}

	const resized = document.createElement("canvas");
	resized.width = width;
	resized.height = height;
	const context = resized.getContext("2d");
	if (context === null)
	{
		return source;
	}

	context.imageSmoothingQuality = "high";
	context.drawImage(source, 0, 0, width, height);

	return resized;
}
