import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { questionsText, tallyOf, verdictLine } from "../../src/features/form/questions.ts";

describe("the head of a result", () =>
{
	it("says how many questions there are as a sentence", () =>
	{
		assert.equal(verdictLine(1, 0), "Une question à poser");
		assert.equal(verdictLine(3, 2), "3 questions à poser");
		assert.equal(verdictLine(0, 2), "Rien à demander pour l’instant");
		assert.equal(verdictLine(0, 0), "Rien à demander");
	});

	it("counts each outcome in words", () =>
	{
		assert.equal(tallyOf("needs-review", 2), "2 à demander");
		assert.equal(tallyOf("incomplete", 1), "1 non vérifié");
		assert.equal(tallyOf("incomplete", 0), "0 non vérifié");
		assert.equal(tallyOf("consistent", 6), "6 cohérents");
	});

	it("copies only the questions, numbered, each with where it is", () =>
	{
		assert.equal(
			questionsText([
				{ status: "consistent", question: null, context: "Monture" },
				{ status: "needs-review", question: "Pouvez-vous le vérifier ?", context: "Verre gauche" },
				// Only what is to be asked is copied, even if another check carries a sentence.
				{ status: "incomplete", question: "Quelle est la correction ?", context: "Verre droit" },
				{ status: "needs-review", question: "Jusqu’à quelle date ?", context: "Validité du devis" },
			]),
			"1. Verre gauche : Pouvez-vous le vérifier ?\n2. Validité du devis : Jusqu’à quelle date ?",
		);
	});
});
