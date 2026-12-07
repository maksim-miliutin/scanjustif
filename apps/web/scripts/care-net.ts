/** What a script of the publication does to reach a service: ask again when a new try can help, say what happened when it cannot. */

export type Wait = (milliseconds: number) => Promise<void>;

export const sleep: Wait = (milliseconds) => new Promise((resolve) => setTimeout(resolve, milliseconds));

/** The shape of `fetch`, so that a test can stand in for the network. */
export type Fetch = (input: string, init?: RequestInit) => Promise<Response>;

/** A failure that a later try may fix: no answer, a server in trouble, too many requests. */
export class Transient extends Error
{
}

/** The pause before the second try; each next one is longer. */
const PAUSE = 2000;

/** Runs the task again after a Transient failure, up to `tries` times in all. Any other error stops it. */
export async function retrying<T>(task: () => Promise<T>, options: { tries?: number; wait?: Wait } = {}): Promise<T>
{
	const { tries = 4, wait = sleep } = options;
	for (let attempt = 1; ; attempt++)
	{
		try
		{
			return await task();
		}
		catch (error)
		{
			if (!(error instanceof Transient) || attempt >= tries)
			{
				throw error;
			}

			await wait(PAUSE * attempt);
		}
	}
}

async function excerpt(response: Response): Promise<string>
{
	try
	{
		return (await response.text()).replace(/\s+/g, " ").trim().slice(0, 200);
	}
	catch
	{
		return "";
	}
}

/** One request, with its failure told in words: `what` names the service and the file. */
export async function request(fetcher: Fetch, url: string, init: RequestInit, what: string): Promise<Response>
{
	let response: Response;
	try
	{
		response = await fetcher(url, init);
	}
	catch (error)
	{
		throw new Transient(`${what}: no answer (${error instanceof Error ? error.message : String(error)})`, { cause: error });
	}

	if (response.ok)
	{
		return response;
	}

	const detail = await excerpt(response);
	const message = `${what}: HTTP ${response.status}${detail === "" ? "" : `, ${detail}`}`;
	throw response.status === 429 || response.status >= 500 ? new Transient(message) : new Error(message);
}

/** A JSON document, asked again on a failure that a new try can fix. */
export async function fetchJson(fetcher: Fetch, url: string, what: string, wait?: Wait): Promise<unknown>
{
	return retrying(async () =>
	{
		const response = await request(fetcher, url, { headers: { accept: "application/json" } }, what);
		try
		{
			return (await response.json()) as unknown;
		}
		catch (error)
		{
			throw new Transient(`${what}: the answer is not JSON`, { cause: error });
		}
	}, { wait });
}
