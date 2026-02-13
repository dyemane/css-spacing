import { computeOverlayRects } from "../lib/geometry.js";
import type { Settings, SpacingModel } from "../lib/types.js";
import styles from "./styles.css?inline";

let container: HTMLDivElement | null = null;
let shadowRoot: ShadowRoot | null = null;

function ensureContainer(): ShadowRoot {
	if (container && shadowRoot) return shadowRoot;

	container = document.createElement("div");
	container.id = "css-spacing-overlays";
	shadowRoot = container.attachShadow({ mode: "closed" });

	const styleEl = document.createElement("style");
	styleEl.textContent = styles;
	shadowRoot.appendChild(styleEl);

	document.body.appendChild(container);
	return shadowRoot;
}

export function renderOverlays(model: SpacingModel, settings: Settings): void {
	const root = ensureContainer();

	// Clear previous overlays (keep the <style> element)
	const children = root.children;
	for (let i = children.length - 1; i >= 0; i--) {
		if (children[i].tagName !== "STYLE") {
			children[i].remove();
		}
	}

	const allRects = computeOverlayRects(model);
	const rects = settings.showGap
		? allRects
		: allRects.filter((r) => r.type !== "gap");
	const fragment = document.createDocumentFragment();

	for (const rect of rects) {
		const div = document.createElement("div");
		div.className = `csi-overlay csi-overlay--${rect.type}`;
		div.style.cssText = `
			transform: translate(${rect.x}px, ${rect.y}px);
			width: ${rect.width}px;
			height: ${rect.height}px;
			--csi-opacity: ${settings.opacity};
		`;

		if (settings.showValues && rect.value !== 0) {
			const label = document.createElement("span");
			label.className = "csi-label";
			label.textContent = `${Math.round(rect.value)}px`;
			div.appendChild(label);
		}

		fragment.appendChild(div);
	}

	root.appendChild(fragment);
}

export function removeOverlays(): void {
	if (!shadowRoot) return;
	const children = shadowRoot.children;
	for (let i = children.length - 1; i >= 0; i--) {
		if (children[i].tagName !== "STYLE") {
			children[i].remove();
		}
	}
}

export function isOverlayElement(el: Element): boolean {
	return el === container;
}
