import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";

import { linesFromText } from "../../src/domain/documents/lines.ts";
import { parseReceipt } from "../../src/domain/receipts/parse.ts";
import type { ReceiptDraft, ReceiptFieldName } from "../../src/domain/receipts/types.ts";

/** What a person reads on the receipt. Null when it is not printed. */
type Wanted = string | number | null | { candidates: readonly (string | number)[] };

type Sample = {
	id: string;
	kind: "receipt" | "card-slip";
	lines: readonly string[];
	expected: Record<ReceiptFieldName, Wanted>;
};

/** "asked": the printed value is offered, and the person has to confirm it. */
type Outcome = "right" | "asked" | "not-found" | "wrong";

const file = fileURLToPath(new URL("../../../../fixtures/receipts.json", import.meta.url));
const samples = JSON.parse(readFileSync(file, "utf8")) as Sample[];
const receipts = samples.filter((sample) => sample.kind === "receipt");
const slips = samples.filter((sample) => sample.kind === "card-slip");

function read(sample: Sample): ReceiptDraft
{
	// The mark is there for people. A real receipt has no such line.
	const lines = sample.lines.filter((line) => line !== "Fictif");

	return parseReceipt({ page: 1, lines: linesFromText(lines.join("\n")) });
}

function outcome(field: ReceiptDraft[ReceiptFieldName], wanted: Wanted): Outcome
{
	if (field.status === "missing")
	{
		return wanted === null ? "right" : "not-found";
	}

	const offered: readonly (string | number)[] =
		field.status === "needs-review" ? field.candidates.map((candidate) => candidate.value) : [field.value];
	if (wanted === null)
	{
		return field.status === "needs-review" ? "asked" : "wrong";
	}

	// Several printed values that a person cannot choose between must all be shown.
	if (typeof wanted === "object")
	{
		if (field.status !== "needs-review")
		{
			return "wrong";
		}

		return wanted.candidates.every((value) => offered.includes(value)) ? "right" : "not-found";
	}

	if (field.status !== "needs-review")
	{
		return field.value === wanted ? "right" : "wrong";
	}

	return offered.includes(wanted) ? "asked" : "not-found";
}

const results = receipts.flatMap((sample) =>
{
	const draft = read(sample);

	return Object.entries(sample.expected).map(([name, wanted]) => ({
		at: `${sample.id} ${name}`,
		outcome: outcome(draft[name as ReceiptFieldName], wanted),
	}));
});

function fieldsThat(wanted: Outcome): string[]
{
	return results.filter((result) => result.outcome === wanted).map((result) => result.at);
}

// A change in these lists is a change in what people see. Update them on purpose.
describe("the invented receipts", () =>
{
	it("are all there", () =>
	{
		assert.deepEqual([receipts.length, slips.length, results.length], [28, 2, 252]);
	});

	it("never get a value suggested that they do not show", () =>
	{
		assert.deepEqual(fieldsThat("wrong"), []);
	});

	it("ask for confirmation only on these fields", () =>
	{
		assert.deepEqual(fieldsThat("asked"), [
			"r02 purchaseDate",
			"r06 merchant",
			"r08 merchant",
			"r12 merchant",
			"r13 merchant",
			"r14 merchant",
			"r19 purchaseDate",
			"r23 totalCents",
			"r24 totalCents",
			"r24 tenderedCents",
			"r24 changeCents",
			"r25 totalCents",
			"r28 merchant",
		]);
	});

	it("lose only these printed values", () =>
	{
		assert.deepEqual(fieldsThat("not-found"), ["r17 totalCents", "r20 tenderedCents"]);
	});

	it("never get a purchase total suggested from a card slip", () =>
	{
		for (const slip of slips)
		{
			assert.notEqual(read(slip).totalCents.status, "suggested", slip.id);
		}
	});
});
