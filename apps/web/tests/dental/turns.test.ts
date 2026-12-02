import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { firstTable, turnsToTry } from "../../src/features/dental/turns.ts";
import { OFFICIAL, pageOf, QUOTE_ROWS, QUOTE_TOTALS, tableItems } from "../support/quote-pages.ts";

const TABLE = [pageOf(1, tableItems(OFFICIAL, QUOTE_ROWS, QUOTE_TOTALS))];
const NO_TABLE = [pageOf(1, [{ text: "Devis", x: 100, y: 100 }])];

/** A reader that answers for each turn, and remembers the turns it was asked for. */
function reader(answers: Partial<Record<number, typeof TABLE | "failed" | "cancelled">>)
{
	const asked: number[] = [];

	return {
		asked,
		read: (turns: number) =>
		{
			asked.push(turns);

			return Promise.resolve(answers[turns] ?? NO_TABLE);
		},
	};
}

describe("turnsToTry", () =>
{
	it("tries a picture taller than wide turned first, as the page of the table lies in width", () =>
	{
		assert.deepEqual(turnsToTry(1080, 1920), [1, 3, 0]);
		assert.deepEqual(turnsToTry(1920, 1080), [0, 1, 3]);
		assert.deepEqual(turnsToTry(1000, 1000), [0, 1, 3]);
	});
});

describe("firstTable", () =>
{
	it("keeps the first turn that shows a table", async () =>
	{
		const { asked, read } = reader({ 1: TABLE, 3: TABLE });
		const reading = await firstTable([0, 1, 3], read);

		assert.ok(typeof reading !== "string");
		assert.equal(reading.lineCount, 3);
		assert.deepEqual(asked, [0, 1]);
	});

	it("stops at once when the reading is cancelled or fails", async () =>
	{
		for (const problem of ["cancelled", "failed"] as const)
		{
			const { asked, read } = reader({ 1: problem, 3: TABLE });

			assert.equal(await firstTable([1, 3, 0], read), problem);
			assert.deepEqual(asked, [1]);
		}
	});

	it("says there is no table once every turn was tried", async () =>
	{
		const { asked, read } = reader({});

		assert.equal(await firstTable([0, 1, 3], read), "no-table");
		assert.deepEqual(asked, [0, 1, 3]);
	});
});
