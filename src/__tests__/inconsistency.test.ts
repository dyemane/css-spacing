import { describe, expect, it } from "vitest";
import { detectInconsistencies } from "../lib/inconsistency.js";
import type { SpacingModel } from "../lib/types.js";

function makeRect(overrides: Partial<DOMRect> = {}): DOMRect {
	return {
		top: 100,
		right: 300,
		bottom: 200,
		left: 100,
		width: 200,
		height: 100,
		x: 100,
		y: 100,
		toJSON: () => {},
		...overrides,
	} as DOMRect;
}

function makeModel(overrides: Partial<SpacingModel> = {}): SpacingModel {
	return {
		margin: { top: 0, right: 0, bottom: 0, left: 0 },
		padding: { top: 0, right: 0, bottom: 0, left: 0 },
		gap: null,
		boundingRect: makeRect(),
		childRects: [],
		flexDirection: null,
		...overrides,
	};
}

describe("detectInconsistencies", () => {
	it("returns empty array when all siblings match", () => {
		const siblings = [
			makeModel({ margin: { top: 10, right: 0, bottom: 0, left: 0 } }),
			makeModel({ margin: { top: 10, right: 0, bottom: 0, left: 0 } }),
			makeModel({ margin: { top: 10, right: 0, bottom: 0, left: 0 } }),
		];
		expect(detectInconsistencies(siblings)).toEqual([]);
	});

	it("returns empty array for difference below threshold", () => {
		const siblings = [
			makeModel({ margin: { top: 10, right: 0, bottom: 0, left: 0 } }),
			makeModel({ margin: { top: 11, right: 0, bottom: 0, left: 0 } }),
		];
		expect(detectInconsistencies(siblings, 2)).toEqual([]);
	});

	it("flags one outlier with correct property and values", () => {
		const siblings = [
			makeModel({ margin: { top: 10, right: 0, bottom: 0, left: 0 } }),
			makeModel({ margin: { top: 10, right: 0, bottom: 0, left: 0 } }),
			makeModel({
				margin: { top: 20, right: 0, bottom: 0, left: 0 },
				boundingRect: makeRect({ top: 200 }),
			}),
		];
		const result = detectInconsistencies(siblings);

		expect(result).toHaveLength(1);
		expect(result[0].childIndex).toBe(2);
		expect(result[0].property).toBe("margin-top");
		expect(result[0].value).toBe(20);
		expect(result[0].expectedValue).toBe(10);
		expect(result[0].rect.top).toBe(200);
	});

	it("returns empty array for a single child", () => {
		const siblings = [
			makeModel({ margin: { top: 10, right: 0, bottom: 0, left: 0 } }),
		];
		expect(detectInconsistencies(siblings)).toEqual([]);
	});

	it("only flags inconsistent properties, not consistent ones", () => {
		const siblings = [
			makeModel({
				margin: { top: 10, right: 0, bottom: 0, left: 0 },
				padding: { top: 0, right: 0, bottom: 0, left: 8 },
			}),
			makeModel({
				margin: { top: 10, right: 0, bottom: 0, left: 0 },
				padding: { top: 0, right: 0, bottom: 0, left: 8 },
			}),
			makeModel({
				margin: { top: 10, right: 0, bottom: 0, left: 0 },
				padding: { top: 0, right: 0, bottom: 0, left: 20 },
			}),
		];
		const result = detectInconsistencies(siblings);

		expect(result).toHaveLength(1);
		expect(result[0].property).toBe("padding-left");
		expect(result[0].childIndex).toBe(2);
	});

	it("flags only the outlier among three siblings", () => {
		const siblings = [
			makeModel({ padding: { top: 16, right: 0, bottom: 0, left: 0 } }),
			makeModel({ padding: { top: 16, right: 0, bottom: 0, left: 0 } }),
			makeModel({ padding: { top: 8, right: 0, bottom: 0, left: 0 } }),
		];
		const result = detectInconsistencies(siblings);

		expect(result).toHaveLength(1);
		expect(result[0].childIndex).toBe(2);
		expect(result[0].expectedValue).toBe(16);
		expect(result[0].value).toBe(8);
	});

	it("groups sub-pixel values within threshold", () => {
		const siblings = [
			makeModel({ margin: { top: 8, right: 0, bottom: 0, left: 0 } }),
			makeModel({ margin: { top: 8.5, right: 0, bottom: 0, left: 0 } }),
			makeModel({ margin: { top: 12, right: 0, bottom: 0, left: 0 } }),
		];
		const result = detectInconsistencies(siblings, 2);

		expect(result).toHaveLength(1);
		expect(result[0].childIndex).toBe(2);
		expect(result[0].value).toBe(12);
		// Expected is the average of the [8, 8.5] group
		expect(result[0].expectedValue).toBe(8.3); // rounded to 1 decimal
	});

	it("returns empty array for zero siblings", () => {
		expect(detectInconsistencies([])).toEqual([]);
	});

	it("detects inconsistencies across multiple properties", () => {
		const siblings = [
			makeModel({
				margin: { top: 10, right: 5, bottom: 0, left: 0 },
			}),
			makeModel({
				margin: { top: 20, right: 15, bottom: 0, left: 0 },
			}),
			makeModel({
				margin: { top: 10, right: 5, bottom: 0, left: 0 },
			}),
		];
		const result = detectInconsistencies(siblings);

		const props = result.map((r) => r.property);
		expect(props).toContain("margin-top");
		expect(props).toContain("margin-right");
		// All flagged on child 1
		expect(result.every((r) => r.childIndex === 1)).toBe(true);
	});
});
