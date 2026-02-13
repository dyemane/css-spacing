import { describe, expect, it } from "vitest";
import { computeOverlayRects } from "../lib/geometry.js";
import type { SpacingModel } from "../lib/types.js";

function makeModel(overrides: Partial<SpacingModel> = {}): SpacingModel {
	return {
		margin: { top: 0, right: 0, bottom: 0, left: 0 },
		padding: { top: 0, right: 0, bottom: 0, left: 0 },
		gap: null,
		boundingRect: {
			top: 100,
			right: 300,
			bottom: 200,
			left: 100,
			width: 200,
			height: 100,
			x: 100,
			y: 100,
			toJSON: () => {},
		} as DOMRect,
		...overrides,
	};
}

describe("computeOverlayRects", () => {
	it("returns empty array when all values are zero", () => {
		const rects = computeOverlayRects(makeModel());
		expect(rects).toHaveLength(0);
	});

	it("computes top margin rect", () => {
		const model = makeModel({
			margin: { top: 10, right: 0, bottom: 0, left: 0 },
		});
		const rects = computeOverlayRects(model);
		const top = rects.find((r) => r.type === "margin" && r.side === "top");

		expect(top).toBeDefined();
		expect(top?.x).toBe(100); // rect.left - margin.left (0)
		expect(top?.y).toBe(90); // rect.top - margin.top
		expect(top?.width).toBe(200); // rect.width + margin.left + margin.right
		expect(top?.height).toBe(10);
		expect(top?.value).toBe(10);
	});

	it("computes right margin rect", () => {
		const model = makeModel({
			margin: { top: 0, right: 15, bottom: 0, left: 0 },
		});
		const rects = computeOverlayRects(model);
		const right = rects.find((r) => r.type === "margin" && r.side === "right");

		expect(right).toBeDefined();
		expect(right?.x).toBe(300); // rect.right
		expect(right?.y).toBe(100); // rect.top
		expect(right?.width).toBe(15);
		expect(right?.height).toBe(100); // rect.height
	});

	it("computes bottom margin rect", () => {
		const model = makeModel({
			margin: { top: 0, right: 0, bottom: 20, left: 0 },
		});
		const rects = computeOverlayRects(model);
		const bottom = rects.find(
			(r) => r.type === "margin" && r.side === "bottom",
		);

		expect(bottom).toBeDefined();
		expect(bottom?.x).toBe(100);
		expect(bottom?.y).toBe(200); // rect.bottom
		expect(bottom?.width).toBe(200);
		expect(bottom?.height).toBe(20);
	});

	it("computes left margin rect", () => {
		const model = makeModel({
			margin: { top: 0, right: 0, bottom: 0, left: 25 },
		});
		const rects = computeOverlayRects(model);
		const left = rects.find((r) => r.type === "margin" && r.side === "left");

		expect(left).toBeDefined();
		expect(left?.x).toBe(75); // rect.left - margin.left
		expect(left?.y).toBe(100);
		expect(left?.width).toBe(25);
		expect(left?.height).toBe(100);
	});

	it("computes all four margin rects with correct spanning", () => {
		const model = makeModel({
			margin: { top: 10, right: 20, bottom: 10, left: 20 },
		});
		const rects = computeOverlayRects(model);
		const margins = rects.filter((r) => r.type === "margin");

		expect(margins).toHaveLength(4);

		// Top and bottom span full width including left+right margins
		const top = margins.find((r) => r.side === "top");
		expect(top?.width).toBe(240); // 200 + 20 + 20
	});

	it("computes top padding rect", () => {
		const model = makeModel({
			padding: { top: 8, right: 0, bottom: 0, left: 0 },
		});
		const rects = computeOverlayRects(model);
		const top = rects.find((r) => r.type === "padding" && r.side === "top");

		expect(top).toBeDefined();
		expect(top?.x).toBe(100); // rect.left
		expect(top?.y).toBe(100); // rect.top
		expect(top?.width).toBe(200); // rect.width
		expect(top?.height).toBe(8);
	});

	it("computes right padding rect (inset by top/bottom padding)", () => {
		const model = makeModel({
			padding: { top: 10, right: 12, bottom: 10, left: 0 },
		});
		const rects = computeOverlayRects(model);
		const right = rects.find((r) => r.type === "padding" && r.side === "right");

		expect(right).toBeDefined();
		expect(right?.x).toBe(288); // rect.right - padding.right
		expect(right?.y).toBe(110); // rect.top + padding.top
		expect(right?.width).toBe(12);
		expect(right?.height).toBe(80); // rect.height - padding.top - padding.bottom
	});

	it("computes bottom padding rect", () => {
		const model = makeModel({
			padding: { top: 0, right: 0, bottom: 16, left: 0 },
		});
		const rects = computeOverlayRects(model);
		const bottom = rects.find(
			(r) => r.type === "padding" && r.side === "bottom",
		);

		expect(bottom).toBeDefined();
		expect(bottom?.x).toBe(100);
		expect(bottom?.y).toBe(184); // rect.bottom - padding.bottom
		expect(bottom?.width).toBe(200);
		expect(bottom?.height).toBe(16);
	});

	it("computes left padding rect (inset by top/bottom padding)", () => {
		const model = makeModel({
			padding: { top: 5, right: 0, bottom: 5, left: 10 },
		});
		const rects = computeOverlayRects(model);
		const left = rects.find((r) => r.type === "padding" && r.side === "left");

		expect(left).toBeDefined();
		expect(left?.x).toBe(100); // rect.left
		expect(left?.y).toBe(105); // rect.top + padding.top
		expect(left?.width).toBe(10);
		expect(left?.height).toBe(90); // rect.height - padding.top - padding.bottom
	});

	it("skips rects with zero values", () => {
		const model = makeModel({
			margin: { top: 10, right: 0, bottom: 0, left: 0 },
			padding: { top: 0, right: 8, bottom: 0, left: 0 },
		});
		const rects = computeOverlayRects(model);
		expect(rects).toHaveLength(2);
		expect(rects[0].type).toBe("margin");
		expect(rects[0].side).toBe("top");
		expect(rects[1].type).toBe("padding");
		expect(rects[1].side).toBe("right");
	});

	it("handles negative margins", () => {
		const model = makeModel({
			margin: { top: -10, right: 0, bottom: 0, left: 0 },
		});
		const rects = computeOverlayRects(model);
		const top = rects.find((r) => r.type === "margin" && r.side === "top");

		expect(top).toBeDefined();
		expect(top?.y).toBe(110); // rect.top - (-10) = 110
		expect(top?.height).toBe(-10);
		expect(top?.value).toBe(-10);
	});

	it("produces both margin and padding rects for full box", () => {
		const model = makeModel({
			margin: { top: 10, right: 10, bottom: 10, left: 10 },
			padding: { top: 5, right: 5, bottom: 5, left: 5 },
		});
		const rects = computeOverlayRects(model);
		const margins = rects.filter((r) => r.type === "margin");
		const paddings = rects.filter((r) => r.type === "padding");

		expect(margins).toHaveLength(4);
		expect(paddings).toHaveLength(4);
	});
});
