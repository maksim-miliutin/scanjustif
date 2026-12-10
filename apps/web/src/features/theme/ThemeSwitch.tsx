import { useEffect, useState } from "react";

import { keepTheme, otherTheme, shownTheme, themeOf, type Theme } from "./theme.ts";

const SYSTEM_DARK = "(prefers-color-scheme: dark)";

/** The drawing of the button in each theme: a moon in the light one, to go dark; a sun in the dark one, to come back. */
const DRAWINGS: Record<Theme, string> = {
	dark: "M12 3.5v1.6M12 18.9v1.6M3.5 12h1.6M18.9 12h1.6M6 6l1.1 1.1M16.9 16.9 18 18M6 18l1.1-1.1M16.9 7.1 18 6M15.6 12a3.6 3.6 0 1 1-7.2 0 3.6 3.6 0 0 1 7.2 0z",
	light: "M19.5 14.6A7.9 7.9 0 0 1 9.4 4.5a7.9 7.9 0 1 0 10.1 10.1z",
};

/**
 * The button at the end of the bar that turns the page light or dark. index.html set the
 * theme kept from an earlier visit; without one the page follows the system, also when it
 * changes while the page is open.
 */
export function ThemeSwitch()
{
	const root = document.documentElement;
	const [chosen, setChosen] = useState<Theme | null>(() => themeOf(root.dataset["theme"]));
	const [systemDark, setSystemDark] = useState(() => window.matchMedia(SYSTEM_DARK).matches);

	useEffect(() =>
	{
		const query = window.matchMedia(SYSTEM_DARK);
		const follow = () => setSystemDark(query.matches);
		query.addEventListener("change", follow);

		return () => query.removeEventListener("change", follow);
	}, []);

	const theme = shownTheme(chosen, systemDark);
	const label = theme === "dark" ? "Passer au thème clair" : "Passer au thème sombre";

	return (
		<button
			type="button"
			className="theme"
			title={label}
			onClick={() =>
			{
				const next = otherTheme(theme);
				root.dataset["theme"] = next;
				keepTheme(next, () => window.localStorage);
				setChosen(next);
			}}
		>
			<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
				<path d={DRAWINGS[theme]} />
			</svg>
			<span className="visually-hidden">{label}</span>
		</button>
	);
}
