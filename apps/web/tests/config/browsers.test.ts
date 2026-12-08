import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";

// The workflows are read as text: nothing here runs them. Installing the browsers once stood still for the
// whole 20 minutes of the job, on a runner image that had just become the default; the rules below keep
// the two jobs that install them on an image that is known, and make a stall end sooner and by itself.
const workflows = {
	"check.yml": { job: "browser" },
	"deploy.yml": { job: "build" },
} as const;

const INSTALL = "npx playwright install --with-deps chromium webkit";
const IMAGE = "ubuntu-24.04";

function read(file: string): string[]
{
	return readFileSync(new URL(`../../../../.github/workflows/${file}`, import.meta.url), "utf8").split("\n");
}

/** The lines of one job of a workflow, from its name to the next job. */
function jobOf(lines: string[], name: string): string[]
{
	const start = lines.findIndex((line) => line === `  ${name}:`);
	assert.notEqual(start, -1, `no job ${name}`);
	const length = lines.slice(start + 1).findIndex((line) => /^ {2}\S/.test(line) || /^\S/.test(line));

	return lines.slice(start, length === -1 ? undefined : start + 1 + length);
}

/** The lines of the step that holds a command, from its dash to the next dash. */
function stepOf(job: string[], command: string): string[]
{
	const at = job.findIndex((line) => line.includes(command));
	assert.notEqual(at, -1, `no step runs ${command}`);
	let first = at;
	while (first > 0 && !/^ {6}- /.test(job[first]!))
	{
		first -= 1;
	}
	let last = at + 1;
	while (last < job.length && !/^ {6}- /.test(job[last]!) && !/^ {0,5}\S/.test(job[last]!))
	{
		last += 1;
	}

	return job.slice(first, last);
}

describe("the jobs that install the browsers", () =>
{
	for (const [file, { job }] of Object.entries(workflows))
	{
		describe(`${file}, job ${job}`, () =>
		{
			const lines = read(file);

			it("runs on an image that is named, not on the one that is the default of the day", () =>
			{
				assert.ok(jobOf(lines, job).some((line) => line === `    runs-on: ${IMAGE}`));
			});

			it("gives the installation its own limit, shorter than the one of the job", () =>
			{
				const step = stepOf(jobOf(lines, job), INSTALL);
				const limit = step.map((line) => /^\s+timeout-minutes: (\d+)$/.exec(line)?.[1]).find((found) => found !== undefined);
				assert.ok(limit !== undefined, "the step has no limit");
				assert.ok(Number(limit) <= 10, `${limit} minutes`);
				const whole = jobOf(lines, job).map((line) => /^ {4}timeout-minutes: (\d+)$/.exec(line)?.[1]).find((found) => found !== undefined);
				assert.ok(Number(limit) < Number(whole), "the step may take as long as the job");
			});

			it("installs the same two browsers that the tests start, and nothing else", () =>
			{
				const installs = lines.filter((line) => line.includes("playwright install"));
				assert.deepEqual(installs.map((line) => line.trim().replace(/^(- )?run: /, "")), [INSTALL]);
			});
		});
	}
});
