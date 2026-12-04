/** What one control of a form holds. "absent": the person marked the value as not on the document. */
export type Entry = { text: string; absent: boolean };

/** Whether anything was typed or marked absent in these controls. */
export function typedAny(entries: Iterable<Entry>): boolean
{
	for (const entry of entries)
	{
		if (entry.absent || entry.text.trim() !== "")
		{
			return true;
		}
	}

	return false;
}
