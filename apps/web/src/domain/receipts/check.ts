import type { CheckStatus, FieldSource } from "../documents/types.ts";
import type { ReceiptDraft, ReceiptFieldName } from "./types.ts";

export type ReceiptRuleId = "total" | "cash-change" | "subtotal-discount";

export type ReceiptCheck = { ruleId: ReceiptRuleId; sources: readonly FieldSource[] } & (
	| { status: Extract<CheckStatus, "consistent" | "needs-review">; expectedCents: number; foundCents: number }
	| { status: Extract<CheckStatus, "incomplete">; missing: readonly ReceiptFieldName[] }
);

type AmountName = "totalCents" | "subtotalCents" | "discountCents" | "tenderedCents" | "cardCents" | "changeCents";

type Rule = {
	ruleId: ReceiptRuleId;
	/** The rule applies once any of these is known, even if disputed, and then needs all of them. */
	parts: readonly [AmountName, AmountName];
	optional?: AmountName;
	expected: (valueOf: (name: AmountName) => number) => number;
};

const RULES: readonly Rule[] = [
	{
		ruleId: "cash-change",
		parts: ["tenderedCents", "changeCents"],
		optional: "cardCents",
		expected: (valueOf) => valueOf("tenderedCents") + valueOf("cardCents") - valueOf("changeCents"),
	},
	{
		ruleId: "subtotal-discount",
		parts: ["subtotalCents", "discountCents"],
		expected: (valueOf) => valueOf("subtotalCents") - valueOf("discountCents"),
	},
];

/** Compares confirmed amounts only. An empty result means there was nothing to compare. */
export function checkReceipt(receipt: ReceiptDraft): ReceiptCheck[]
{
	const confirmed = (name: AmountName) =>
	{
		const field = receipt[name];

		return field.status === "confirmed" ? field : null;
	};

	const results: ReceiptCheck[] = [];
	for (const { ruleId, parts, optional, expected } of RULES)
	{
		const known = parts.some((name) => confirmed(name) !== null || receipt[name].status === "needs-review");
		if (!known)
		{
			continue;
		}

		const required: readonly AmountName[] = ["totalCents", ...parts];
		const used = optional === undefined ? required : [...required, optional];
		const sources = used.flatMap((name) => confirmed(name)?.source ?? []);
		// An optional part may be absent, but a disputed one must not count as zero.
		const missing = used.filter(
			(name) => receipt[name].status === "needs-review" || (required.includes(name) && confirmed(name) === null),
		);
		if (missing.length > 0)
		{
			results.push({ ruleId, status: "incomplete", sources, missing });
			continue;
		}

		const valueOf = (name: AmountName) => confirmed(name)?.value ?? 0;
		const expectedCents = expected(valueOf);
		const foundCents = valueOf("totalCents");
		const status = expectedCents === foundCents ? "consistent" : "needs-review";
		results.push({ ruleId, status, sources, expectedCents, foundCents });
	}

	if (results.length === 0 && confirmed("totalCents") === null)
	{
		results.push({ ruleId: "total", status: "incomplete", sources: [], missing: ["totalCents"] });
	}

	return results;
}
