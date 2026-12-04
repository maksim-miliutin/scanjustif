import type { LensDesign } from "./types.ts";

/**
 * Price limits (PLV, prix limites de vente) of the 100 % santé offer in optics, in cents,
 * copied from the LPP list of 2 December 2026, title II, chapter 2, section 1 (glasses).
 * They are those of the avis of 16 April 2019, in force since the offer began on
 * 1 January 2020. The LPP prints them for group codes, which the quotes no longer show,
 * so a lens is found from its design and its correction, as the LPP describes it.
 * https://www.ameli.fr/sites/default/files/Documents/LPP%2002-12-26.pdf
 * https://www.legifrance.gouv.fr/jorf/id/JORFTEXT000038377017
 */
export const OPTICAL_LIMITS_CHECKED_ON = "2026-12-03";

/** First day of the 100 % santé offer in optics. */
export const OPTICAL_LIMITS_FROM = "2020-01-01";

/** Class A frame, adult or child (2222124, 2254242). */
export const FRAME_LIMIT_CENTS = 3000;

/** Adaptation of class A lenses by the optician (2226435). */
export const ADAPTATION_LIMIT_CENTS = 1000;

/** Pairing, level 3; levels 1 and 2 are 5 and 10 euros (2206987, 2232252, 2222503). */
export const PAIRING_LIMIT_CENTS = 1500;

/** Plano lens of class A, with neither sphere nor cylinder (2263927). */
const NEUTRAL_LIMIT_CENTS = 2000;

/**
 * How the LPP sorts a lens once the cylinder is written as positive:
 * "sphere", no cylinder; "cylinder", sphere 0 or below with a cylinder of 0.25 to 4;
 * "high-cylinder", sphere 0 or below with a cylinder above 4; "sum", sphere above 0 with
 * a cylinder, sorted by S, the sphere plus the cylinder.
 */
type Shape = "sphere" | "cylinder" | "high-cylinder" | "sum";

/** Steps of power, in hundredths of a dioptre: up to 2, 4, 6, 8, 12, then above 12. */
const STEPS = [200, 400, 600, 800, 1200] as const;

type Row = readonly [code: string, design: LensDesign, shape: Shape, sign: "+" | "-" | null, step: number, limitCents: number];

const LENSES: readonly Row[] = [
	["2229362", "unifocal", "sphere", "+", 0, 3250],
	["2238444", "unifocal", "sphere", "+", 1, 3750],
	["2238823", "unifocal", "sphere", "+", 2, 4750],
	["2260509", "unifocal", "sphere", "+", 3, 4750],
	["2274380", "unifocal", "sphere", "+", 4, 9750],
	["2203316", "unifocal", "sphere", "+", 5, 9750],
	["2263287", "unifocal", "sphere", "-", 0, 3250],
	["2254911", "unifocal", "sphere", "-", 1, 3750],
	["2201814", "unifocal", "sphere", "-", 2, 4750],
	["2214840", "unifocal", "sphere", "-", 3, 4750],
	["2223394", "unifocal", "sphere", "-", 4, 9750],
	["2254727", "unifocal", "sphere", "-", 5, 9750],
	["2234050", "unifocal", "cylinder", null, 0, 3750],
	["2231235", "unifocal", "cylinder", null, 1, 4250],
	["2217525", "unifocal", "cylinder", null, 2, 5250],
	["2241392", "unifocal", "cylinder", null, 3, 5250],
	["2277266", "unifocal", "cylinder", null, 4, 10250],
	["2220384", "unifocal", "cylinder", null, 5, 10250],
	["2255520", "unifocal", "high-cylinder", null, 0, 5250],
	["2284071", "unifocal", "high-cylinder", null, 1, 5750],
	["2266080", "unifocal", "high-cylinder", null, 2, 6750],
	["2238409", "unifocal", "high-cylinder", null, 3, 6750],
	["2293390", "unifocal", "high-cylinder", null, 4, 11750],
	["2236586", "unifocal", "high-cylinder", null, 5, 11750],
	["2218559", "unifocal", "sum", null, 0, 3750],
	["2254584", "unifocal", "sum", null, 1, 4250],
	["2258406", "unifocal", "sum", null, 2, 5250],
	["2203871", "unifocal", "sum", null, 3, 5250],
	["2231258", "unifocal", "sum", null, 4, 10250],
	["2215905", "unifocal", "sum", null, 5, 10250],
	["2267240", "multifocal", "sphere", "+", 0, 4500],
	["2264884", "multifocal", "sphere", "+", 1, 5000],
	["2241009", "multifocal", "sphere", "+", 2, 6000],
	["2209193", "multifocal", "sphere", "+", 3, 6000],
	["2253248", "multifocal", "sphere", "+", 4, 6000],
	["2237829", "multifocal", "sphere", "+", 5, 10000],
	["2245190", "multifocal", "sphere", "-", 0, 4500],
	["2235977", "multifocal", "sphere", "-", 1, 5000],
	["2232648", "multifocal", "sphere", "-", 2, 6000],
	["2234357", "multifocal", "sphere", "-", 3, 6000],
	["2217229", "multifocal", "sphere", "-", 4, 6000],
	["2272398", "multifocal", "sphere", "-", 5, 10000],
	["2216885", "multifocal", "cylinder", null, 0, 6000],
	["2245875", "multifocal", "cylinder", null, 1, 6500],
	["2223626", "multifocal", "cylinder", null, 2, 7500],
	["2201754", "multifocal", "cylinder", null, 3, 7500],
	["2261087", "multifocal", "cylinder", null, 4, 7500],
	["2247093", "multifocal", "cylinder", null, 5, 11500],
	["2288293", "multifocal", "high-cylinder", null, 0, 7500],
	["2204563", "multifocal", "high-cylinder", null, 1, 8000],
	["2292544", "multifocal", "high-cylinder", null, 2, 9000],
	["2234245", "multifocal", "high-cylinder", null, 3, 9000],
	["2256910", "multifocal", "high-cylinder", null, 4, 9000],
	["2256560", "multifocal", "high-cylinder", null, 5, 13000],
	["2234475", "multifocal", "sum", null, 0, 6000],
	["2225648", "multifocal", "sum", null, 1, 6500],
	["2228931", "multifocal", "sum", null, 2, 7500],
	["2287514", "multifocal", "sum", null, 3, 7500],
	["2275847", "multifocal", "sum", null, 4, 7500],
	["2237775", "multifocal", "sum", null, 5, 11500],
	["2210635", "progressive", "sphere", "+", 0, 7500],
	["2279934", "progressive", "sphere", "+", 1, 8000],
	["2217376", "progressive", "sphere", "+", 2, 9000],
	["2221917", "progressive", "sphere", "+", 3, 9000],
	["2274730", "progressive", "sphere", "+", 4, 13000],
	["2221604", "progressive", "sphere", "+", 5, 13000],
	["2249229", "progressive", "sphere", "-", 0, 7500],
	["2296803", "progressive", "sphere", "-", 1, 8000],
	["2282913", "progressive", "sphere", "-", 2, 9000],
	["2272748", "progressive", "sphere", "-", 3, 9000],
	["2248030", "progressive", "sphere", "-", 4, 13000],
	["2243511", "progressive", "sphere", "-", 5, 13000],
	["2236362", "progressive", "cylinder", null, 0, 9000],
	["2210061", "progressive", "cylinder", null, 1, 9500],
	["2215957", "progressive", "cylinder", null, 2, 10500],
	["2252177", "progressive", "cylinder", null, 3, 10500],
	["2216359", "progressive", "cylinder", null, 4, 14500],
	["2236066", "progressive", "cylinder", null, 5, 14500],
	["2268273", "progressive", "high-cylinder", null, 0, 11500],
	["2229209", "progressive", "high-cylinder", null, 1, 12000],
	["2295175", "progressive", "high-cylinder", null, 2, 13000],
	["2224270", "progressive", "high-cylinder", null, 3, 13000],
	["2299196", "progressive", "high-cylinder", null, 4, 17000],
	["2234334", "progressive", "high-cylinder", null, 5, 17000],
	["2209342", "progressive", "sum", null, 0, 9000],
	["2286118", "progressive", "sum", null, 1, 9500],
	["2244203", "progressive", "sum", null, 2, 10500],
	["2218950", "progressive", "sum", null, 3, 10500],
	["2297910", "progressive", "sum", null, 4, 14500],
	["2228411", "progressive", "sum", null, 5, 14500],
];

function stepOf(hundredths: number): number
{
	const step = STEPS.findIndex((top) => hundredths <= top);

	return step === -1 ? STEPS.length : step;
}

/**
 * The price limit of a class A lens, in cents. Powers are in hundredths of a dioptre, as
 * on the prescription; a negative cylinder is first written the other way, as the LPP does.
 */
export function lensLimit(design: LensDesign, sphere: number, cylinder: number): number
{
	const [s, c] = cylinder < 0 ? [sphere + cylinder, -cylinder] : [sphere, cylinder];
	if (design === "unifocal" && s === 0 && c === 0)
	{
		return NEUTRAL_LIMIT_CENTS;
	}

	const [shape, sign, step]: [Shape, "+" | "-" | null, number] =
		c === 0
			? ["sphere", s > 0 ? "+" : "-", stepOf(Math.abs(s))]
			: s <= 0
				? [c > 400 ? "high-cylinder" : "cylinder", null, stepOf(-s)]
				: ["sum", null, stepOf(s + c)];

	const row = LENSES.find((each) => each[1] === design && each[2] === shape && each[3] === sign && each[4] === step);

	return row![5];
}

/** The lowest and the highest limit of a design, for a lens whose correction is not known. */
export function lensLimitRange(design: LensDesign): { lowestCents: number; highestCents: number }
{
	const limits = LENSES.filter((each) => each[1] === design).map((each) => each[5]);
	if (design === "unifocal")
	{
		limits.push(NEUTRAL_LIMIT_CENTS);
	}

	return { lowestCents: Math.min(...limits), highestCents: Math.max(...limits) };
}

/** Codes of the table, for the tests. */
export function listedLensCodes(): readonly string[]
{
	return LENSES.map((each) => each[0]);
}
