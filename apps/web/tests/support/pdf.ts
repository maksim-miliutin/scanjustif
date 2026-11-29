/** Builds a small PDF with invented text, so that no binary file has to be committed. */
export type PdfText = { text: string; x: number; y: number };

export type PdfOptions = { rotate?: 0 | 90 };

// Helvetica with WinAnsiEncoding: the two characters outside Latin-1 that receipts need.
const WIN_ANSI: Record<string, number> = { "€": 0x80, "’": 0x92 };

function literal(text: string): string
{
	const bytes = [...text].map((character) => WIN_ANSI[character] ?? character.charCodeAt(0));

	return String.fromCharCode(...bytes).replace(/[\\()]/g, "\\$&");
}

export function makePdf(pages: readonly (readonly PdfText[])[], { rotate = 0 }: PdfOptions = {}): Uint8Array
{
	const objects = [
		"<< /Type /Catalog /Pages 2 0 R >>",
		`<< /Type /Pages /Count ${pages.length} /Kids [${pages.map((_, index) => `${4 + index * 2} 0 R`).join(" ")}] >>`,
		"<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>",
	];
	pages.forEach((texts, index) =>
	{
		const content = texts
			.map(({ text, x, y }) => `BT /F1 12 Tf ${x} ${y} Td (${literal(text)}) Tj ET`)
			.join("\n");
		objects.push(
			`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 300 400] /Rotate ${rotate} ` +
				`/Resources << /Font << /F1 3 0 R >> >> /Contents ${5 + index * 2} 0 R >>`,
			`<< /Length ${content.length} >>\nstream\n${content}\nendstream`,
		);
	});

	let file = "%PDF-1.7\n";
	const offsets = objects.map((body, index) =>
	{
		const offset = file.length;
		file += `${index + 1} 0 obj\n${body}\nendobj\n`;

		return offset;
	});
	const table = offsets.map((offset) => `${String(offset).padStart(10, "0")} 00000 n \n`).join("");
	const start = file.length;
	file += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${table}`;
	file += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${start}\n%%EOF\n`;

	return new Uint8Array(Buffer.from(file, "latin1"));
}
