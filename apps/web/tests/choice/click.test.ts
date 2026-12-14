import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { isPlainClick } from "../../src/features/choice/click.ts";

const click = { button: 0, metaKey: false, ctrlKey: false, shiftKey: false, altKey: false };

describe("a link of the site", () =>
{
	it("opens its page in place on a plain click", () =>
	{
		assert.equal(isPlainClick(click), true);
	});

	it("leaves the browser open a new tab or window when a key is held or another button pressed", () =>
	{
		for (const key of ["metaKey", "ctrlKey", "shiftKey", "altKey"] as const)
		{
			assert.equal(isPlainClick({ ...click, [key]: true }), false, key);
		}
		assert.equal(isPlainClick({ ...click, button: 1 }), false);
	});
});
