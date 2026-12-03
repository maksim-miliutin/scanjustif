import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { dailyFee, flatParticipationCap } from "../../src/domain/invoice/rates.ts";

describe("official amounts paid by the patient", () =>
{
	// Order of 27 February 2026, in force on 1 March 2026; 20 € and 15 € before, since 2018.
	it("gives the daily fee of the day, in psychiatry or not", () =>
	{
		assert.deepEqual([dailyFee("2026-02-28", false), dailyFee("2026-02-28", true)], [2000, 1500]);
		assert.deepEqual([dailyFee("2026-03-01", false), dailyFee("2026-03-01", true)], [2300, 1700]);
		assert.deepEqual([dailyFee("2018-01-01", false), dailyFee("2031-06-30", true)], [2000, 1700]);
		assert.equal(dailyFee("2017-12-31", false), null);
	});

	// Decree 2026-228, "plafonnée à 32 euros" from 1 April 2026; 24 € from 1 January 2019.
	it("gives the cap of the flat participation of the day", () =>
	{
		assert.deepEqual([flatParticipationCap("2026-03-31"), flatParticipationCap("2026-04-01")], [2400, 3200]);
		assert.equal(flatParticipationCap("2019-01-01"), 2400);
		assert.equal(flatParticipationCap("2018-12-31"), null);
	});
});
