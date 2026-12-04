import type { Finding, QuoteCheck } from "../../domain/dental/check.ts";
import type { DocumentFieldName, LineFieldName } from "../../domain/dental/types.ts";

export const fieldId = (line: number | null, name: LineFieldName | DocumentFieldName) =>
	line === null ? `dental-${name}` : `dental-${line}-${name}`;

/** The fields a finding is about. The change of the share in 2027 is about no field. */
function fieldsOf(finding: Finding): readonly (LineFieldName | DocumentFieldName)[]
{
	switch (finding.kind)
	{
		case "absent":
			return finding.fields;
		case "above-printed-limit":
		case "above-official-limit":
		case "no-printed-limit":
		case "limit-falls":
			return ["feeCents"];
		case "basket-differs":
			return ["panier"];
		case "limit-differs":
			return ["limitCents"];
		case "device-above-fee":
			return ["deviceCents"];
		case "paid-above-base":
		case "paid-without-base":
			return ["amoCents"];
		case "rest-differs":
			return ["restCents"];
		case "base-differs":
		case "base-outside-nomenclature":
			return ["base"];
		case "no-material":
			return ["material"];
		case "expired":
		case "no-validity":
			return ["validUntil"];
		case "total-differs":
			return [finding.name];
		case "no-alternative":
			return ["alternatives"];
		case "no-manufacture-place":
		case "subcontracting-without-place":
			return ["madeIn"];
		case "no-subcontracting-answer":
			return ["subcontracting"];
		case "share-changes":
			return [];
	}
}

/** The fields each question is about, so that the form can mark them where the person types. */
export function askedFields(checks: readonly QuoteCheck[]): ReadonlySet<string>
{
	const asked = new Set<string>();
	for (const check of checks.filter((each) => each.status === "needs-review"))
	{
		for (const name of check.findings.flatMap(fieldsOf))
		{
			asked.add(fieldId(check.line, name));
		}
	}

	return asked;
}
