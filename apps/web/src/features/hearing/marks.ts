import type { HearingCheck } from "../../domain/hearing/check.ts";
import type { AidFieldName, DocumentFieldName, Ear } from "../../domain/hearing/types.ts";

export const hearingFieldId = (ear: Ear | null, name: AidFieldName | DocumentFieldName) =>
	ear === null ? `hearing-${name}` : `hearing-${ear}-${name}`;

/** The field each question is about, so that the form can mark it where the person types. */
export function askedFields(checks: readonly HearingCheck[]): ReadonlySet<string>
{
	const asked = new Set<string>();
	for (const check of checks.filter((each) => each.status === "needs-review"))
	{
		switch (check.ruleId)
		{
			case "A1":
				asked.add(hearingFieldId(null, "validUntil"));
				break;
			case "A2":
				asked.add(hearingFieldId(null, "prescribed"));
				break;
			case "A3":
				asked.add(hearingFieldId(null, "offer"));
				break;
			case "A4":
				if (check.item === "right" || check.item === "left")
				{
					asked.add(hearingFieldId(check.item, "priceCents"));
				}

				break;
			case "A5":
				if (check.item === "right" || check.item === "left")
				{
					asked.add(hearingFieldId(check.item, "previous"));
				}

				break;
			case "A6":
				asked.add(hearingFieldId(null, "totalCents"));
				break;
			case "A7":
				asked.add(hearingFieldId(null, "remainingCents"));
				break;
		}
	}

	return asked;
}
