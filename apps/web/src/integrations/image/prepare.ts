import { drawPlan, type Adjustment } from "../../domain/documents/adjust.ts";

/** The picture as the user adjusted it. It is both what is shown and what is read. */
export function preparePicture(source: HTMLCanvasElement, adjustment: Adjustment): HTMLCanvasElement
{
	const plan = drawPlan(source.width, source.height, adjustment);
	if (adjustment.turns === 0 && plan.width === source.width && plan.height === source.height)
	{
		return source;
	}

	const prepared = document.createElement("canvas");
	prepared.width = plan.width;
	prepared.height = plan.height;
	const context = prepared.getContext("2d");
	if (context === null)
	{
		return source;
	}

	context.setTransform(...plan.matrix);
	context.drawImage(source, 0, 0);

	return prepared;
}
