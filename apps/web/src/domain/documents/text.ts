/**
 * Upper-case, accent-free text with single spaces, used only to match labels and month
 * names. The recognised line keeps its own text, which stays the source shown to the user.
 */
export function plainForm(text: string): string
{
	return text
		.normalize("NFD")
		.replace(/\p{M}/gu, "")
		.toUpperCase()
		.replace(/\s+/g, " ")
		.trim();
}
