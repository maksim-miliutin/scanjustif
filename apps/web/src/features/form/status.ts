import type { CheckStatus } from "../../domain/documents/types.ts";

export type Outcome = Exclude<CheckStatus, "read-only">;

export const STATUS_LABELS: Record<Outcome, string> = {
	"needs-review": "À demander",
	incomplete: "Non vérifié",
	consistent: "Cohérent",
};

/** What to ask comes first. */
export const STATUS_ORDER: readonly Outcome[] = ["needs-review", "incomplete", "consistent"];
