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

function getFlexDirection(style: CSSStyleDeclaration): "row" | "column" | null {
	const display = style.display;

	if (display === "flex" || display === "inline-flex") {
		const dir = style.flexDirection;
		return dir === "column" || dir === "column-reverse" ? "column" : "row";
	}

	if (display === "grid" || display === "inline-grid") {
		const flow = style.gridAutoFlow;
		return flow.startsWith("column") ? "column" : "row";
	}

	return null;
}

export function getSpacingModel(element: Element): SpacingModel {
	const style = getComputedStyle(element);
	const rect = element.getBoundingClientRect();
	const gap = parseGap(style);
	const flexDirection = getFlexDirection(style);

	const childRects: DOMRect[] = [];
	if (gap && element.children.length > 0) {
		for (let i = 0; i < element.children.length; i++) {
			childRects.push(element.children[i].getBoundingClientRect());
		}
	}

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
		gap,
		boundingRect: rect,
		childRects,
		flexDirection,
	};
}
