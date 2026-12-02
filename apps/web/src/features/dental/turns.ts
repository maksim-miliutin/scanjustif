import { readQuote, type QuoteReading } from "../../domain/dental/read.ts";
import type { Adjustment } from "../../domain/documents/adjust.ts";
import type { DocumentPage } from "../../domain/documents/types.ts";

type Turns = Adjustment["turns"];

/**
 * Quarter turns clockwise to try on a photo, in this order, until its table is found. The
 * page of the table lies in width, so a picture taller than wide was most likely taken
 * turned. Turning a picture upside down is not tried: a phone rarely gives one.
 */
export function turnsToTry(width: number, height: number): readonly Turns[]
{
	return height > width ? [1, 3, 0] : [0, 1, 3];
}

type Pages = readonly Pick<DocumentPage, "page" | "lines">[];

/** The reading of the first turn that shows a table. A cancel or a failure stops at once. */
export async function firstTable(
	turns: readonly Turns[],
	read: (turns: Turns) => Promise<Pages | "failed" | "cancelled">,
): Promise<Extract<QuoteReading, { found: true }> | "no-table" | "failed" | "cancelled">
{
	for (const each of turns)
	{
		const pages = await read(each);
		if (typeof pages === "string")
		{
			return pages;
		}

		const reading = readQuote(pages);
		if (reading.found)
		{
			return reading;
		}
	}

	return "no-table";
}
