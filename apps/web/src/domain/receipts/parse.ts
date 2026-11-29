import type { DocumentPage } from "../documents/types.ts";
import { readAmounts } from "./amounts.ts";
import { readCurrency, readMerchant, readPurchaseDate } from "./header.ts";
import type { ReceiptDraft } from "./types.ts";

export function parseReceipt(page: Pick<DocumentPage, "page" | "lines">): ReceiptDraft
{
	return {
		merchant: readMerchant(page),
		purchaseDate: readPurchaseDate(page),
		currency: readCurrency(page),
		...readAmounts(page),
	};
}
