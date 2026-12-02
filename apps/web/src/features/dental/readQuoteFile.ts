import { readQuote } from "../../domain/dental/read.ts";
import type { QuoteEntry } from "../../domain/dental/review.ts";
import { checkFile, HEAD_BYTES, type FileProblem } from "../../domain/documents/files.ts";
import type { DocumentPage } from "../../domain/documents/types.ts";
import { hasUsableText } from "../../integrations/pdf/lines.ts";
import type { PdfProblem } from "../../integrations/pdf/open.ts";

export type QuoteFileProblem = FileProblem | PdfProblem | "picture" | "no-text" | "no-table";

export type QuoteFileReading =
	| { ok: true; entry: QuoteEntry; lineCount: number; pages: readonly number[] }
	| { ok: false; problem: QuoteFileProblem };

/** Reads the text of a PDF quote on this device. A picture is refused for now. */
export async function readQuoteFile(file: File): Promise<QuoteFileReading>
{
	try
	{
		const head = new Uint8Array(await file.slice(0, HEAD_BYTES).arrayBuffer());
		const check = checkFile(head, file.size);
		if (!check.ok)
		{
			return check;
		}

		if (check.kind !== "pdf")
		{
			return { ok: false, problem: "picture" };
		}

		// PDF.js is large, so it is downloaded only when a PDF is chosen.
		const { loadPdf } = await import("../../integrations/pdf/load.ts");
		const opening = await loadPdf(new Uint8Array(await file.arrayBuffer()));
		if (!opening.ok)
		{
			return opening;
		}

		const pages: DocumentPage[] = [];
		try
		{
			for (let number = 1; number <= opening.document.pageCount; number++)
			{
				pages.push(await opening.document.readPage(number));
			}
		}
		finally
		{
			await opening.document.close();
		}

		if (!pages.some((page) => hasUsableText(page.lines)))
		{
			return { ok: false, problem: "no-text" };
		}

		const reading = readQuote(pages);

		return reading.found ? { ok: true, ...reading } : { ok: false, problem: "no-table" };
	}
	catch
	{
		return { ok: false, problem: "unreadable" };
	}
}
