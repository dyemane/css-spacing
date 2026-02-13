export interface BoxSides {
	top: number;
	right: number;
	bottom: number;
	left: number;
}

export interface SpacingModel {
	margin: BoxSides;
	padding: BoxSides;
	gap: { row: number; column: number } | null;
	boundingRect: DOMRect;
	childRects: DOMRect[];
	flexDirection: "row" | "column" | null;
}

export interface OverlayRect {
	type: "margin" | "padding" | "gap";
	side: "top" | "right" | "bottom" | "left";
	x: number;
	y: number;
	width: number;
	height: number;
	value: number;
}

export interface Settings {
	enabled: boolean;
	showValues: boolean;
	opacity: number;
	showGap: boolean;
	showInconsistencies: boolean; // default false — opt-in per tab
}

export type MessageType =
	| { type: "toggle" }
	| { type: "getState" }
	| { type: "updateSettings"; settings: Partial<Settings> };

export interface Inconsistency {
	childIndex: number;
	property: string;
	value: number;
	expectedValue: number;
	rect: DOMRect;
}
