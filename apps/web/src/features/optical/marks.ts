import type { OpticalCheck } from "../../domain/optical/check.ts";
import type { DocumentFieldName, LensFieldName, OfferItem, Side } from "../../domain/optical/types.ts";

export const opticalFieldId = (side: Side | null, name: LensFieldName | DocumentFieldName) =>
	side === null ? `optical-${name}` : `optical-${side}-${name}`;

const PRICES: Record<OfferItem, string> = {
	frame: opticalFieldId(null, "frameCents"),
	right: opticalFieldId("right", "priceCents"),
	left: opticalFieldId("left", "priceCents"),
	adaptation: opticalFieldId(null, "adaptationCents"),
	pairing: opticalFieldId(null, "pairingCents"),
	supplements: opticalFieldId(null, "supplementsCents"),
};

/** The field each question is about, so that the form can mark it where the person types. */
export function askedFields(checks: readonly OpticalCheck[]): ReadonlySet<string>
{
	const asked = new Set<string>();
	for (const check of checks.filter((each) => each.status === "needs-review"))
	{
		switch (check.ruleId)
		{
			case "O1":
				asked.add(opticalFieldId(null, "validUntil"));
				break;
			case "O2":
				asked.add(opticalFieldId(null, "offer"));
				break;
			case "O3":
				if (check.item !== null)
				{
					asked.add(PRICES[check.item]);
				}

				break;
			case "O4":
				asked.add(opticalFieldId(null, "subtotalCents"));
				break;
			case "O5":
				asked.add(opticalFieldId(null, "remainingCents"));
				break;
		}
	}

	return asked;
}
