import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
	ADULT_LIMIT_CENTS,
	aidLimit,
	HEARING_LIMITS_FROM,
	RENEWAL_MONTHS,
	YOUNG_LIMIT_CENTS,
} from "../../src/domain/hearing/limits.ts";

describe("the limits of the 100 % santé hearing aids", () =>
{
	it("are 950 euros an ear from 20, 1 400 euros before 20 or for a blind person", () =>
	{
		assert.equal(ADULT_LIMIT_CENTS, 95000);
		assert.equal(YOUNG_LIMIT_CENTS, 140000);
		assert.equal(aidLimit("adult"), 95000);
		assert.equal(aidLimit("young"), 140000);
	});

	it("apply to quotes from 1 January 2021", () =>
	{
		assert.equal(HEARING_LIMITS_FROM, "2021-01-01");
	});

	it("let an aid be renewed after four years", () =>
	{
		assert.equal(RENEWAL_MONTHS, 48);
	});
});
