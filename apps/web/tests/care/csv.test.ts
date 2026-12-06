import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { readCsv, writeCsv } from "../../src/domain/care/csv.ts";

describe("CSV", () =>
{
	it("reads back what it writes, commas, quotes and line breaks included", () =>
	{
		const rows = [
			["key", "street", "note"],
			["a", "12, rue \"Fictive\"", ""],
			["b", "line one\nline two", "end\r\nagain"],
		];

		assert.deepEqual(readCsv(writeCsv(rows)), rows);
	});

	it("quotes only the cells that need it", () =>
	{
		assert.equal(writeCsv([["a", "b c", "d,e", "f\"g"]]), "a,b c,\"d,e\",\"f\"\"g\"\n");
	});

	it("reads Windows line ends, a byte order mark and no final line end", () =>
	{
		assert.deepEqual(readCsv("﻿a,b\r\n1,2\r\n"), [["a", "b"], ["1", "2"]]);
		assert.deepEqual(readCsv("a,b\n1,2"), [["a", "b"], ["1", "2"]]);
	});

	it("keeps empty cells at the end of a row", () =>
	{
		assert.deepEqual(readCsv("a,,\n"), [["a", "", ""]]);
		assert.deepEqual(readCsv("a,b\n1,"), [["a", "b"], ["1", ""]]);
		assert.deepEqual(readCsv("a\n\"\""), [["a"], [""]]);
	});

	it("reads nothing from empty text", () =>
	{
		assert.deepEqual(readCsv(""), []);
	});

	it("stops on a quote that is never closed", () =>
	{
		assert.throws(() => readCsv("a,\"b\n1,2\n"), /quote/);
	});
});
