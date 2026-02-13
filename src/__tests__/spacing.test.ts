import { afterEach, describe, expect, it, vi } from "vitest";
import { getSpacingModel } from "../lib/spacing.js";

afterEach(() => {
	vi.restoreAllMocks();
});

function mockElement(
	styleProps: Record<string, string>,
	rect: Partial<DOMRect> = {},
): Element {
	const fullRect = {
		top: 100,
		right: 300,
		bottom: 200,
		left: 100,
		width: 200,
		height: 100,
		x: 100,
		y: 100,
		toJSON: () => {},
		...rect,
	};

	const style: Record<string, string> = {
		marginTop: "0px",
		marginRight: "0px",
		marginBottom: "0px",
		marginLeft: "0px",
		paddingTop: "0px",
		paddingRight: "0px",
		paddingBottom: "0px",
		paddingLeft: "0px",
		display: "block",
		rowGap: "normal",
		columnGap: "normal",
		...styleProps,
	};

	const el = {
		getBoundingClientRect: () => fullRect as DOMRect,
	} as unknown as Element;

	vi.stubGlobal(
		"getComputedStyle",
		() => style as unknown as CSSStyleDeclaration,
	);

	return el;
}

describe("getSpacingModel", () => {
	it("parses all margin and padding values", () => {
		const el = mockElement({
			marginTop: "10px",
			marginRight: "20px",
			marginBottom: "30px",
			marginLeft: "40px",
			paddingTop: "5px",
			paddingRight: "15px",
			paddingBottom: "25px",
			paddingLeft: "35px",
		});

		const model = getSpacingModel(el);

		expect(model.margin).toEqual({ top: 10, right: 20, bottom: 30, left: 40 });
		expect(model.padding).toEqual({
			top: 5,
			right: 15,
			bottom: 25,
			left: 35,
		});
	});

	it("returns zero values (not undefined) for unset spacing", () => {
		const el = mockElement({});
		const model = getSpacingModel(el);

		expect(model.margin).toEqual({ top: 0, right: 0, bottom: 0, left: 0 });
		expect(model.padding).toEqual({ top: 0, right: 0, bottom: 0, left: 0 });
	});

	it("returns null gap for non-flex/grid elements", () => {
		const el = mockElement({ display: "block" });
		const model = getSpacingModel(el);
		expect(model.gap).toBeNull();
	});

	it("returns null gap for inline elements", () => {
		const el = mockElement({ display: "inline" });
		const model = getSpacingModel(el);
		expect(model.gap).toBeNull();
	});

	it("detects flex container gap", () => {
		const el = mockElement({
			display: "flex",
			rowGap: "10px",
			columnGap: "20px",
		});
		const model = getSpacingModel(el);
		expect(model.gap).toEqual({ row: 10, column: 20 });
	});

	it("detects inline-flex gap", () => {
		const el = mockElement({
			display: "inline-flex",
			rowGap: "8px",
			columnGap: "0px",
		});
		const model = getSpacingModel(el);
		expect(model.gap).toEqual({ row: 8, column: 0 });
	});

	it("detects grid container gap", () => {
		const el = mockElement({
			display: "grid",
			rowGap: "16px",
			columnGap: "24px",
		});
		const model = getSpacingModel(el);
		expect(model.gap).toEqual({ row: 16, column: 24 });
	});

	it("detects inline-grid gap", () => {
		const el = mockElement({
			display: "inline-grid",
			rowGap: "4px",
			columnGap: "4px",
		});
		const model = getSpacingModel(el);
		expect(model.gap).toEqual({ row: 4, column: 4 });
	});

	it("returns null gap when flex/grid has zero gap", () => {
		const el = mockElement({
			display: "flex",
			rowGap: "0px",
			columnGap: "0px",
		});
		const model = getSpacingModel(el);
		expect(model.gap).toBeNull();
	});

	it("handles gap: normal (NaN → 0)", () => {
		const el = mockElement({
			display: "flex",
			rowGap: "normal",
			columnGap: "normal",
		});
		const model = getSpacingModel(el);
		expect(model.gap).toBeNull();
	});

	it("handles negative margins", () => {
		const el = mockElement({
			marginTop: "-10px",
			marginLeft: "-5px",
		});
		const model = getSpacingModel(el);
		expect(model.margin.top).toBe(-10);
		expect(model.margin.left).toBe(-5);
	});

	it("includes bounding rect", () => {
		const el = mockElement({}, { top: 50, left: 80, width: 300, height: 150 });
		const model = getSpacingModel(el);
		expect(model.boundingRect.top).toBe(50);
		expect(model.boundingRect.left).toBe(80);
		expect(model.boundingRect.width).toBe(300);
		expect(model.boundingRect.height).toBe(150);
	});
});
