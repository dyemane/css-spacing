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

	// Gap rects between children
	if (model.gap && model.childRects.length >= 2) {
		const direction = model.flexDirection ?? "row";
		const children = [...model.childRects];

		if (direction === "row") {
			// Group children into rows by similar top values
			const rows = groupByRow(children);
			for (const row of rows) {
				row.sort((a, b) => a.left - b.left);
				for (let i = 0; i < row.length - 1; i++) {
					const gapX = row[i].right;
					const gapWidth = row[i + 1].left - row[i].right;
					if (gapWidth <= 0) continue;
					const sharedTop = Math.max(row[i].top, row[i + 1].top);
					const sharedBottom = Math.min(row[i].bottom, row[i + 1].bottom);
					if (sharedBottom <= sharedTop) continue;
					rects.push({
						type: "gap",
						side: "right",
						x: gapX,
						y: sharedTop,
						width: gapWidth,
						height: sharedBottom - sharedTop,
						value: model.gap.column,
					});
				}
			}
			// Row-gap rects between adjacent rows
			for (let i = 0; i < rows.length - 1; i++) {
				const prevRow = rows[i];
				const nextRow = rows[i + 1];
				const gapY = Math.max(...prevRow.map((r) => r.bottom));
				const gapTop = Math.min(...nextRow.map((r) => r.top));
				const gapHeight = gapTop - gapY;
				if (gapHeight <= 0) continue;
				const allRects = [...prevRow, ...nextRow];
				const x = Math.min(...allRects.map((r) => r.left));
				const right = Math.max(...allRects.map((r) => r.right));
				rects.push({
					type: "gap",
					side: "bottom",
					x,
					y: gapY,
					width: right - x,
					height: gapHeight,
					value: model.gap.row,
				});
			}
		} else {
			// Group children into columns by similar left values
			const cols = groupByColumn(children);
			for (const col of cols) {
				col.sort((a, b) => a.top - b.top);
				for (let i = 0; i < col.length - 1; i++) {
					const gapY = col[i].bottom;
					const gapHeight = col[i + 1].top - col[i].bottom;
					if (gapHeight <= 0) continue;
					const sharedLeft = Math.max(col[i].left, col[i + 1].left);
					const sharedRight = Math.min(col[i].right, col[i + 1].right);
					if (sharedRight <= sharedLeft) continue;
					rects.push({
						type: "gap",
						side: "bottom",
						x: sharedLeft,
						y: gapY,
						width: sharedRight - sharedLeft,
						height: gapHeight,
						value: model.gap.row,
					});
				}
			}
			// Column-gap rects between adjacent columns
			for (let i = 0; i < cols.length - 1; i++) {
				const prevCol = cols[i];
				const nextCol = cols[i + 1];
				const gapX = Math.max(...prevCol.map((r) => r.right));
				const gapLeft = Math.min(...nextCol.map((r) => r.left));
				const gapWidth = gapLeft - gapX;
				if (gapWidth <= 0) continue;
				const allRects = [...prevCol, ...nextCol];
				const y = Math.min(...allRects.map((r) => r.top));
				const bottom = Math.max(...allRects.map((r) => r.bottom));
				rects.push({
					type: "gap",
					side: "right",
					x: gapX,
					y,
					width: gapWidth,
					height: bottom - y,
					value: model.gap.column,
				});
			}
		}
	}

	return rects;
}

function groupByRow(rects: DOMRect[]): DOMRect[][] {
	const sorted = [...rects].sort((a, b) => a.top - b.top);
	const rows: DOMRect[][] = [];
	for (const r of sorted) {
		const lastRow = rows[rows.length - 1];
		if (lastRow && Math.abs(r.top - lastRow[0].top) < 2) {
			lastRow.push(r);
		} else {
			rows.push([r]);
		}
	}
	return rows;
}

function groupByColumn(rects: DOMRect[]): DOMRect[][] {
	const sorted = [...rects].sort((a, b) => a.left - b.left);
	const cols: DOMRect[][] = [];
	for (const r of sorted) {
		const lastCol = cols[cols.length - 1];
		if (lastCol && Math.abs(r.left - lastCol[0].left) < 2) {
			lastCol.push(r);
		} else {
			cols.push([r]);
		}
	}
	return cols;
}
