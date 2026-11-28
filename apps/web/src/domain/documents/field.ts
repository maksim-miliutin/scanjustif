import type { Field } from "./types.ts";

export type Reading<T> = {
	value: T;
	lineIds: readonly string[];
	doubtful?: boolean;
};

/**
 * Equal values are merged. A single value is suggested only when the caller trusts it and
 * at least one reading of it is clean. Everything else is left for the user to decide.
 */
export function fieldFromReadings<T>(page: number, readings: readonly Reading<T>[], trusted: boolean): Field<T>
{
	const groups = new Map<T, { lineIds: Set<string>; clean: boolean }>();
	for (const reading of readings)
	{
		const group = groups.get(reading.value) ?? { lineIds: new Set<string>(), clean: false };
		reading.lineIds.forEach((id) => group.lineIds.add(id));
		group.clean ||= reading.doubtful !== true;
		groups.set(reading.value, group);
	}

	const candidates = [...groups].map(([value, group]) => ({
		value,
		source: { kind: "document" as const, page, lineIds: [...group.lineIds] },
	}));

	const [first] = candidates;
	if (first === undefined)
	{
		return { status: "missing" };
	}

	if (trusted && candidates.length === 1 && groups.get(first.value)?.clean === true)
	{
		return { status: "suggested", ...first };
	}

	return { status: "needs-review", candidates };
}
