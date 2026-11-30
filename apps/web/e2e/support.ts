import { crc32, deflateSync } from "node:zlib";

export type Site = { url: string; close: () => Promise<void> };

/** The built site, served from this computer. E2E_URL points the tests at another server. */
export async function startSite(): Promise<Site>
{
	const given = process.env["E2E_URL"];
	if (given !== undefined)
	{
		return { url: given, close: () => Promise.resolve() };
	}

	const { preview } = await import("vite");
	const server = await preview({ preview: { port: 4173, strictPort: true } });
	const url = server.resolvedUrls?.local[0];
	if (url === undefined)
	{
		await server.close();
		throw new Error("The preview server gave no address");
	}

	return { url, close: () => server.close() };
}

function chunk(type: string, data: Buffer): Buffer
{
	const body = Buffer.concat([Buffer.from(type, "latin1"), data]);
	const length = Buffer.alloc(4);
	length.writeUInt32BE(data.length);
	const sum = Buffer.alloc(4);
	sum.writeUInt32BE(crc32(body));

	return Buffer.concat([length, body, sum]);
}

/** A plain grey PNG of any size, built here so that no large file is kept in the repository. */
export function greyPng(width: number, height: number): Buffer
{
	const header = Buffer.alloc(13);
	header.writeUInt32BE(width, 0);
	header.writeUInt32BE(height, 4);
	// Bits per pixel. The zeros that follow mean grey, without interlacing.
	header[8] = 8;

	// Each row starts with a filter byte, left at zero.
	const rows = Buffer.alloc((width + 1) * height, 200);
	for (let row = 0; row < height; row++)
	{
		rows[row * (width + 1)] = 0;
	}

	return Buffer.concat([
		Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
		chunk("IHDR", header),
		chunk("IDAT", deflateSync(rows, { level: 1 })),
		chunk("IEND", Buffer.alloc(0)),
	]);
}
