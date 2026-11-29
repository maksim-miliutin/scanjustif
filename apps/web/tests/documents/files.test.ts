import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { checkFile, LIMITS } from "../../src/domain/documents/files.ts";

function head(...parts: (number[] | string)[]): Uint8Array
{
	return new Uint8Array(parts.flatMap((part) => (typeof part === "string" ? [...Buffer.from(part, "latin1")] : part)));
}

const pdf = head("%PDF-1.7\n");
const jpeg = head([0xff, 0xd8, 0xff, 0xe0]);
const png = head([0x89], "PNG", [0x0d, 0x0a, 0x1a, 0x0a]);
const webp = head("RIFF", [0, 0, 0, 0], "WEBPVP8 ");

describe("checkFile", () =>
{
	it("knows a file by its first bytes", () =>
	{
		assert.deepEqual(checkFile(pdf, 100), { ok: true, kind: "pdf" });
		assert.deepEqual(checkFile(jpeg, 100), { ok: true, kind: "jpeg" });
		assert.deepEqual(checkFile(png, 100), { ok: true, kind: "png" });
		assert.deepEqual(checkFile(webp, 100), { ok: true, kind: "webp" });
	});

	it("accepts a PDF header preceded by a few stray bytes", () =>
	{
		assert.deepEqual(checkFile(head([0xef, 0xbb, 0xbf], "%PDF-1.4"), 100), { ok: true, kind: "pdf" });
	});

	it("names an empty, unknown or HEIC file", () =>
	{
		assert.deepEqual(checkFile(new Uint8Array(), 0), { ok: false, problem: "empty" });
		assert.deepEqual(checkFile(head("PK", [3, 4]), 100), { ok: false, problem: "unsupported" });
		assert.deepEqual(checkFile(head([0, 0, 0, 0x18], "ftypheic"), 100), { ok: false, problem: "heic" });
		assert.deepEqual(checkFile(head([0, 0, 0, 0x18], "ftypisom"), 100), { ok: false, problem: "unsupported" });
	});

	it("limits an image and a PDF to 20 MiB", () =>
	{
		assert.equal(LIMITS.imageBytes, 20 * 1024 * 1024);
		assert.equal(LIMITS.pdfBytes, 20 * 1024 * 1024);
		assert.equal(checkFile(jpeg, LIMITS.imageBytes).ok, true);
		assert.deepEqual(checkFile(jpeg, LIMITS.imageBytes + 1), { ok: false, problem: "too-large" });
		assert.equal(checkFile(pdf, LIMITS.pdfBytes).ok, true);
		assert.deepEqual(checkFile(pdf, LIMITS.pdfBytes + 1), { ok: false, problem: "too-large" });
	});
});
