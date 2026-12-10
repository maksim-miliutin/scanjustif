/** The two themes of the page. Until a person chooses one, the page takes the one of the system. */
export type Theme = "light" | "dark";

/**
 * The one thing the site keeps in the browser: the theme a person chose with the button of
 * the bar. index.html reads it before the page is drawn, so that the page does not flash.
 */
export const THEME_KEY = "scanjustif-theme";

/** The theme kept, or null when none was chosen or the value is not a theme. */
export function themeOf(value: string | null | undefined): Theme | null
{
	return value === "light" || value === "dark" ? value : null;
}

/** The theme shown: the one chosen, else the one of the system. */
export function shownTheme(chosen: Theme | null, systemDark: boolean): Theme
{
	return chosen ?? (systemDark ? "dark" : "light");
}

/** The theme a press of the button gives. */
export function otherTheme(theme: Theme): Theme
{
	return theme === "dark" ? "light" : "dark";
}

/**
 * Keeps the choice for the next visits. A browser may refuse to keep anything (a private
 * window, or a person who blocks what sites keep): the theme then lasts until the page closes.
 */
export function keepTheme(theme: Theme, storage: () => Pick<Storage, "setItem">): boolean
{
	try
	{
		storage().setItem(THEME_KEY, theme);

		return true;
	}
	catch
	{
		return false;
	}
}
