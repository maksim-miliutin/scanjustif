/**
 * Comma-separated text as the address geocoder of the Géoplateforme reads and writes it
 * (RFC 4180): a cell with a comma, a quote or a line break is quoted, a quote inside is doubled.
 */
export function readCsv(text: string): string[][]
{
	const rows: string[][] = [];
	let row: string[] = [];
	let cell = "";
	let quoted = false;
	let opened = false;

	const source = text.replace(/^﻿/, "");
	for (let at = 0; at < source.length; at++)
	{
		const char = source[at];
		if (quoted)
		{
			if (char !== "\"")
			{
				cell += char;
			}
			else if (source[at + 1] === "\"")
			{
				cell += "\"";
				at++;
			}
			else
			{
				quoted = false;
			}
		}
		else if (char === "\"" && cell === "" && !opened)
		{
			quoted = true;
			opened = true;
		}
		else if (char === ",")
		{
			row.push(cell);
			cell = "";
			opened = false;
		}
		else if (char === "\n" || (char === "\r" && source[at + 1] === "\n"))
		{
			if (char === "\r")
			{
				at++;
			}
			row.push(cell);
			rows.push(row);
			row = [];
			cell = "";
			opened = false;
		}
		else
		{
			cell += char;
		}
	}

	if (quoted)
	{
		throw new Error("CSV ends inside a quote that is never closed");
	}
	if (cell !== "" || opened || row.length > 0)
	{
		row.push(cell);
		rows.push(row);
	}

	return rows;
}

function cellOf(value: string): string
{
	return /[",\r\n]/.test(value) ? `"${value.replace(/"/g, "\"\"")}"` : value;
}

/** Rows as CSV, each ending with a line break. */
export function writeCsv(rows: readonly (readonly string[])[]): string
{
	return rows.map((row) => row.map(cellOf).join(",") + "\n").join("");
}
