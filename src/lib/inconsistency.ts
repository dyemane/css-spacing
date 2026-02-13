import type { Inconsistency, SpacingModel } from "./types.js";

const SPACING_PROPERTIES = [
	"margin.top",
	"margin.right",
	"margin.bottom",
	"margin.left",
	"padding.top",
	"padding.right",
	"padding.bottom",
	"padding.left",
] as const;

type SpacingProperty = (typeof SPACING_PROPERTIES)[number];

function getValue(model: SpacingModel, prop: SpacingProperty): number {
	const [box, side] = prop.split(".") as [
		"margin" | "padding",
		"top" | "right" | "bottom" | "left",
	];
	return model[box][side];
}

function formatProperty(prop: SpacingProperty): string {
	return prop.replace(".", "-");
}

/**
 * Find the mode value using threshold grouping.
 * Values within `threshold` of each other are grouped together.
 * The largest group's average becomes the expected value.
 */
function findMode(values: number[], threshold: number): number {
	if (values.length === 0) return 0;

	const sorted = [...values].sort((a, b) => a - b);
	const groups: number[][] = [[sorted[0]]];

	for (let i = 1; i < sorted.length; i++) {
		const lastGroup = groups[groups.length - 1];
		if (sorted[i] - lastGroup[lastGroup.length - 1] <= threshold) {
			lastGroup.push(sorted[i]);
		} else {
			groups.push([sorted[i]]);
		}
	}

	let largest = groups[0];
	for (let i = 1; i < groups.length; i++) {
		if (groups[i].length > largest.length) {
			largest = groups[i];
		}
	}

	return largest.reduce((sum, v) => sum + v, 0) / largest.length;
}

export function detectInconsistencies(
	siblings: SpacingModel[],
	threshold = 2,
): Inconsistency[] {
	if (siblings.length < 2) return [];

	const results: Inconsistency[] = [];

	for (const prop of SPACING_PROPERTIES) {
		const values = siblings.map((s) => getValue(s, prop));
		const mode = findMode(values, threshold);

		for (let i = 0; i < siblings.length; i++) {
			if (Math.abs(values[i] - mode) > threshold) {
				results.push({
					childIndex: i,
					property: formatProperty(prop),
					value: values[i],
					expectedValue: Math.round(mode * 10) / 10,
					rect: siblings[i].boundingRect,
				});
			}
		}
	}

	return results;
}
