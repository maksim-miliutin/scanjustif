import { useState } from "react";

/**
 * Which fields may show that their value cannot be read. While a value is being typed it
 * is often unreadable for a moment, so a field shows it only once the person has left
 * it, or once the whole form was filled at once.
 */
export function useLeftFields()
{
	const [left, setLeft] = useState<ReadonlySet<string>>(() => new Set());
	const [all, setAll] = useState(false);

	return {
		shows: (id: string) => all || left.has(id),
		leave: (id: string) => setLeft((before) => (before.has(id) ? before : new Set(before).add(id))),
		showAll: () => setAll(true),
		reset: () =>
		{
			setLeft(new Set());
			setAll(false);
		},
	};
}
