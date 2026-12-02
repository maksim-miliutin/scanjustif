import { makePdf } from "./pdf.ts";
import { inventedQuote } from "./quote-pages.ts";

const WIDTH = 842;
const HEIGHT = 595;

/** fixtures/devis-fictif.pdf, built again from its parts. */
export function makeQuotePdf(): Uint8Array
{
	const pages = inventedQuote().map((items) =>
		items.map(({ text, x, y, size = 7 }) => ({ text, x, y: HEIGHT - y, size })));

	return makePdf(pages, { width: WIDTH, height: HEIGHT });
}
