import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";

// The workflow is read as text: nothing here runs it, it holds the rules that a mistake in
// the file would break without any test noticing.
const workflow = readFileSync(new URL("../../../../.github/workflows/deploy.yml", import.meta.url), "utf8");
const lines = workflow.split("\n");

const script = (name: string) => readFileSync(new URL(`../../scripts/${name}`, import.meta.url), "utf8");

/** The lines of each job, by the name of the job. */
function jobs(): Map<string, string[]>
{
	const found = new Map<string, string[]>();
	let current: string[] | null = null;
	let inJobs = false;
	for (const line of lines)
	{
		if (/^jobs:\s*$/.test(line))
		{
			inJobs = true;
		}
		else if (inJobs && /^\S/.test(line))
		{
			inJobs = false;
		}
		const header = inJobs ? /^ {2}([a-z][a-z-]*):\s*$/.exec(line) : null;
		if (header)
		{
			current = [];
			found.set(header[1]!, current);
		}
		else if (current && inJobs)
		{
			current.push(line);
		}
	}

	return found;
}

/** What each `run:` of the file executes: the single line, or the block under `run: |`. */
function commands(): string[]
{
	const found: string[] = [];
	lines.forEach((line, at) =>
	{
		const run = /^(\s*)(?:- )?run:\s*(.*)$/.exec(line);
		if (!run)
		{
			return;
		}

		if (/^[|>][-+]?$/.test(run[2]!))
		{
			const indent = run[1]!.length + (line.trim().startsWith("- ") ? 2 : 0);
			const block: string[] = [];
			for (const next of lines.slice(at + 1))
			{
				if (next.trim() !== "" && next.search(/\S/) <= indent)
				{
					break;
				}
				block.push(next);
			}
			found.push(block.join("\n"));
		}
		else
		{
			found.push(run[2]!);
		}
	});

	return found;
}

describe("the deploy workflow", () =>
{
	it("starts only by hand", () =>
	{
		const triggers = /^on:\n((?: {2}.*\n|\n)+)/m.exec(workflow)![1]!;
		assert.deepEqual([...triggers.matchAll(/^ {2}([a-z_]+):/gm)].map((found) => found[1]), ["workflow_dispatch"]);
	});

	it("runs the data, the build, the publication and the check of the published site, in this order", () =>
	{
		const needs = Object.fromEntries([...jobs()].map(([name, body]) => [name, body.find((line) => /^ {4}needs:/.test(line))?.replace(/^ {4}needs:\s*/, "") ?? null]));
		assert.deepEqual(needs, { care: null, build: "care", publish: "build", live: "publish" });
	});

	it("makes the data and builds only on main, as the build always did", () =>
	{
		for (const name of ["care", "build"])
		{
			assert.ok(jobs().get(name)!.some((line) => line === "    if: github.ref == 'refs/heads/main'"), name);
		}
	});

	it("puts nothing that a person can type, or that a service answers, into a command", () =>
	{
		const found = commands();
		assert.ok(found.length >= 15, `only ${found.length} commands were found`);
		for (const command of found)
		{
			assert.ok(!command.includes("${{"), `a command takes an expression: ${command}`);
		}
	});

	it("uses bash with pipefail everywhere, so a cut that fails inside a pipe stops the job", () =>
	{
		assert.match(workflow, /^defaults:\n {2}run:\n {4}shell: bash$/m);
		for (const [name, body] of jobs())
		{
			if (body.some((line) => /^ {4}defaults:/.test(line)))
			{
				assert.ok(body.some((line) => line === "        shell: bash"), `${name} sets its defaults without the shell`);
			}
		}
	});

	it("pins every action to a version, and the tool that cuts the tiles to a version with its SHA-256", () =>
	{
		const uses = [...workflow.matchAll(/^\s*- uses: (\S+)$/gm)].map((found) => found[1]!);
		assert.ok(uses.length >= 10);
		for (const each of uses)
		{
			assert.match(each, /^[\w-]+\/[\w-]+@v\d+$/, each);
		}

		assert.match(workflow, /^ {6}PMTILES_VERSION: "\d+\.\d+\.\d+"$/m);
		assert.match(workflow, /^ {6}PMTILES_SHA256: "[0-9a-f]{64}"$/m);
		const install = commands().find((command) => command.includes("go-pmtiles"))!;
		assert.match(install, /releases\/download\/v\$\{PMTILES_VERSION\}\/go-pmtiles_\$\{PMTILES_VERSION\}_Linux_x86_64\.tar\.gz/);
		assert.match(install, /sha256sum --check -/);
		assert.ok(install.indexOf("sha256sum") < install.indexOf("tar "), "the archive is checked before it is opened");
	});

	it("keeps the directories on the runner: only the points file and the archive leave the job to the site", () =>
	{
		const care = jobs().get("care")!.join("\n");
		const uploads = [...care.matchAll(/uses: actions\/upload-artifact@v\d+\n\s+(?:if: .*\n\s+)?with:\n((?:\s{10,}.*\n?)+)/g)].map((found) => found[1]!);
		assert.equal(uploads.length, 2);
		const [files, log] = uploads as [string, string];
		assert.match(files, /name: care-files/);
		assert.deepEqual([...files.matchAll(/^\s+(apps\/web\/out\/\S+)$/gm)].map((found) => found[1]), ["apps/web/out/care-points.json", "apps/web/out/region.pmtiles"]);
		assert.match(log, /name: care-log/);
		assert.deepEqual([...log.matchAll(/^\s+(apps\/web\/out\/\S+)$/gm)].map((found) => found[1]), ["apps/web/out/care-report.json", "apps/web/out/archive.json", "apps/web/out/sources.txt"]);
		for (const body of uploads)
		{
			assert.ok(!/RUNNER_TEMP|rpps|finess|\.csv/i.test(body.replace(/^.*name: .*$/gm, "")), body);
		}
	});

	it("adds the data to the site after the browser tests, and checks the site before it is uploaded", () =>
	{
		const build = jobs().get("build")!.join("\n");
		const order = ["npm run test:e2e", "actions/download-artifact", "name: care-files", "path: apps/web/dist/care", "care-publish.ts site", "actions/upload-pages-artifact"].map((part) => build.indexOf(part));
		assert.ok(order.every((at) => at >= 0), order.join(","));
		assert.deepEqual([...order].sort((first, second) => first - second), order);
	});

	it("offers only the zooms that the scripts accept, and the default is one of them", () =>
	{
		const options = [...workflow.matchAll(/options: \[(.*)\]/g)][0]![1]!.split(",").map((each) => Number(each.replaceAll('"', "").trim()));
		assert.ok(options.length >= 2 && options.every((zoom) => Number.isInteger(zoom) && zoom >= 12 && zoom <= 15), options.join(","));
		const given = /max_zoom:[\s\S]*?default: "(\d+)"/.exec(workflow)![1];
		assert.ok(options.includes(Number(given)));
		// The whole region at 15 would weigh more than a site may: 14 is the zoom chosen without a measure.
		assert.equal(given, "14");
		assert.match(script("care-publish.ts"), /zoom < 12 \|\| zoom > 15/);
	});

	it("calls the scripts with the options they have, and reads the outputs they print", () =>
	{
		for (const command of commands())
		{
			for (const call of command.matchAll(/node (?:apps\/web\/)?scripts\/(care-[a-z]+\.ts) ([a-z]+)([^\n|)]*)/g))
			{
				const source = script(call[1]!);
				assert.ok(source.includes(`"${call[2]}"`), `${call[1]} has no command ${call[2]}`);
				for (const flag of call[3]!.matchAll(/ --([a-z-]+)/g))
				{
					assert.match(source, new RegExp(`(?:^|\\s)"?${flag[1]}"?: \\{ type: "string" \\}`, "m"), `${call[1]} has no --${flag[1]}`);
				}
			}
		}

		const printed = script("care-publish.ts");
		for (const output of workflow.matchAll(/steps\.sources\.outputs\.([a-z_]+)/g))
		{
			assert.ok(printed.includes(`${output[1]}=`), `the sources command does not print ${output[1]}`);
		}
		const byJob = jobs();
		assert.ok(byJob.get("build")!.includes("      site_url: https://${{ steps.pages.outputs.host }}${{ steps.pages.outputs.base_path }}/"));
		assert.ok(byJob.get("publish")!.includes("      site_url: ${{ needs.build.outputs.site_url }}"));
		assert.ok(byJob.get("live")!.includes("          SITE_URL: ${{ needs.publish.outputs.site_url }}"));
	});

	it("asks for the whole box of Paris by the script, not by numbers of its own", () =>
	{
		assert.ok(!/--bbox=[-\d]/.test(workflow));
		assert.match(workflow, /--bbox="\$\(node scripts\/care-publish\.ts bbox\)"/);
	});
});
