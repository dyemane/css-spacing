import type { OverlayRect, SpacingModel } from "./types.js";

export function computeOverlayRects(model: SpacingModel): OverlayRect[] {
	const rects: OverlayRect[] = [];
	const { margin, padding, boundingRect: rect } = model;

	// Margin rects (outside the bounding box)
	if (margin.top !== 0) {
		rects.push({
			type: "margin",
			side: "top",
			x: rect.left - margin.left,
			y: rect.top - margin.top,
			width: rect.width + margin.left + margin.right,
			height: margin.top,
			value: margin.top,
		});
	}
	if (margin.right !== 0) {
		rects.push({
			type: "margin",
			side: "right",
			x: rect.right,
			y: rect.top,
			width: margin.right,
			height: rect.height,
			value: margin.right,
		});
	}
	if (margin.bottom !== 0) {
		rects.push({
			type: "margin",
			side: "bottom",
			x: rect.left - margin.left,
			y: rect.bottom,
			width: rect.width + margin.left + margin.right,
			height: margin.bottom,
			value: margin.bottom,
		});
	}
	if (margin.left !== 0) {
		rects.push({
			type: "margin",
			side: "left",
			x: rect.left - margin.left,
			y: rect.top,
			width: margin.left,
			height: rect.height,
			value: margin.left,
		});
	}

	// Padding rects (inside the bounding box)
	if (padding.top !== 0) {
		rects.push({
			type: "padding",
			side: "top",
			x: rect.left,
			y: rect.top,
			width: rect.width,
			height: padding.top,
			value: padding.top,
		});
	}
	if (padding.right !== 0) {
		rects.push({
			type: "padding",
			side: "right",
			x: rect.right - padding.right,
			y: rect.top + padding.top,
			width: padding.right,
			height: rect.height - padding.top - padding.bottom,
			value: padding.right,
		});
	}
	if (padding.bottom !== 0) {
		rects.push({
			type: "padding",
			side: "bottom",
			x: rect.left,
			y: rect.bottom - padding.bottom,
			width: rect.width,
			height: padding.bottom,
			value: padding.bottom,
		});
	}
	if (padding.left !== 0) {
		rects.push({
			type: "padding",
			side: "left",
			x: rect.left,
			y: rect.top + padding.top,
			width: padding.left,
			height: rect.height - padding.top - padding.bottom,
			value: padding.left,
		});
	}

	return rects;
}
