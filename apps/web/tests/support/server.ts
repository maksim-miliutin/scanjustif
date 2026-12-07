import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import type { AddressInfo } from "node:net";
import { Readable } from "node:stream";

/** A server of the test's own on a free port of this machine, for the scripts that talk to a service. */
export type LocalServer = { url: string; requests: string[]; close: () => Promise<void> };

export type Handler = (request: IncomingMessage, response: ServerResponse) => void | Promise<void>;

export async function serve(handler: Handler): Promise<LocalServer>
{
	const requests: string[] = [];
	const server = createServer((request, response) =>
	{
		requests.push(`${request.method} ${request.url}`);
		Promise.resolve(handler(request, response)).catch((error: unknown) =>
		{
			response.statusCode = 500;
			response.end(String(error));
		});
	});
	await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
	const { port } = server.address() as AddressInfo;

	return {
		url: `http://127.0.0.1:${port}`,
		requests,
		close: () => new Promise<void>((resolve) =>
		{
			server.closeAllConnections();
			server.close(() => resolve());
		}),
	};
}

/** The form a script sent, read the way a service reads it. */
export async function formOf(request: IncomingMessage): Promise<FormData>
{
	return new Request("http://127.0.0.1/", {
		method: "POST",
		headers: request.headers as Record<string, string>,
		body: Readable.toWeb(request) as ReadableStream,
		duplex: "half",
	} as RequestInit).formData();
}
