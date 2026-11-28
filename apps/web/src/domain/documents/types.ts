export type Point = { x: number; y: number };

export type RecognizedLine = {
	id: string;
	text: string;
	/** Corners from the top left of the visible image, 0 to 1. Null without geometry. */
	polygon: readonly [Point, Point, Point, Point] | null;
	/** 0 to 1, or null when the engine gives no score. */
	confidence: number | null;
};

export type DocumentPage = {
	schemaVersion: 1;
	page: number;
	width: number;
	height: number;
	source: "pdf-text" | "tesseract" | "paddleocr";
	engineVersion?: string;
	lines: readonly RecognizedLine[];
};

export type FieldSource =
	| { kind: "document"; page: number; lineIds: readonly string[] }
	| { kind: "manual" };

export type Candidate<T> = { value: T; source: FieldSource };

/** "suggested" is what the parser read. Only the user makes a value "confirmed". */
export type Field<T> =
	| { status: "missing" }
	| { status: "suggested"; value: T; source: FieldSource }
	| { status: "needs-review"; candidates: readonly Candidate<T>[] }
	| { status: "confirmed"; value: T; source: FieldSource };

export type CheckStatus = "consistent" | "needs-review" | "incomplete" | "read-only";
