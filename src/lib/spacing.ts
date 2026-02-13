import type { SpacingModel } from "./types.js";

function parseGap(style: CSSStyleDeclaration): SpacingModel["gap"] {
	const display = style.display;
	const isFlexOrGrid =
		display === "flex" ||
		display === "inline-flex" ||
		display === "grid" ||
		display === "inline-grid";

	if (!isFlexOrGrid) return null;

	const rowGap = Number.parseFloat(style.rowGap) || 0;
	const columnGap = Number.parseFloat(style.columnGap) || 0;

	if (rowGap === 0 && columnGap === 0) return null;

	return { row: rowGap, column: columnGap };
}

export function getSpacingModel(element: Element): SpacingModel {
	const style = getComputedStyle(element);
	const rect = element.getBoundingClientRect();

	return {
		margin: {
			top: Number.parseFloat(style.marginTop),
			right: Number.parseFloat(style.marginRight),
			bottom: Number.parseFloat(style.marginBottom),
			left: Number.parseFloat(style.marginLeft),
		},
		padding: {
			top: Number.parseFloat(style.paddingTop),
			right: Number.parseFloat(style.paddingRight),
			bottom: Number.parseFloat(style.paddingBottom),
			left: Number.parseFloat(style.paddingLeft),
		},
		gap: parseGap(style),
		boundingRect: rect,
	};
}
