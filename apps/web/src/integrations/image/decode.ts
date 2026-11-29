import { pictureSize } from "../../domain/documents/size.ts";

export type ImageDecoding =
	| { ok: true; picture: HTMLCanvasElement }
	| { ok: false; problem: "too-many-pixels" | "unreadable" };

/**
 * The browser's own decoder is the final check. The picture is turned as EXIF asks and
 * shrunk when it is larger than the page keeps.
 */
export async function decodeImage(file: Blob): Promise<ImageDecoding>
{
	let bitmap: ImageBitmap;
	try
	{
		bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
	}
	catch
	{
		return { ok: false, problem: "unreadable" };
	}

	try
	{
		const size = pictureSize(bitmap.width, bitmap.height);
		if (size === null)
		{
			return { ok: false, problem: "too-many-pixels" };
		}

		const picture = document.createElement("canvas");
		picture.width = size.width;
		picture.height = size.height;
		const context = picture.getContext("2d");
		if (context === null)
		{
			return { ok: false, problem: "unreadable" };
		}

		context.drawImage(bitmap, 0, 0, size.width, size.height);

		return { ok: true, picture };
	}
	finally
	{
		bitmap.close();
	}
}
