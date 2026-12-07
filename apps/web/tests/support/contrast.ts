function luminance(hex: string): number
{
	const [red, green, blue] = [1, 3, 5].map((at) =>
	{
		const channel = Number.parseInt(hex.slice(at, at + 2), 16) / 255;

		return channel <= 0.040_45 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
	});

	return 0.2126 * red! + 0.7152 * green! + 0.0722 * blue!;
}

/** The contrast ratio of WCAG 2 between two colours written as #rrggbb. */
export function contrast(first: string, second: string): number
{
	const [light, dark] = [luminance(first), luminance(second)].sort((a, b) => b - a);

	return (light! + 0.05) / (dark! + 0.05);
}
