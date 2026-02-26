import { detectInconsistencies } from "../lib/inconsistency.js";
import { getSpacingModel } from "../lib/spacing.js";
import type { Inconsistency, Settings } from "../lib/types.js";
import { isOverlayElement, removeOverlays, renderOverlays } from "./overlay.js";

let enabled = false;
let frozenElement: Element | null = null;
let rafId: number | null = null;

const settings: Settings = {
	enabled: false,
	showValues: true,
	opacity: 0.3,
	showGap: true,
	showInconsistencies: false,
};

// Load saved settings on init (enabled and showInconsistencies are per-tab, never persisted)
chrome.storage.local.get("settings", (result) => {
	if (result.settings) {
		const {
			showInconsistencies: _,
			enabled: __,
			...persisted
		} = result.settings;
		Object.assign(settings, persisted);
	}
});

const MAX_SIBLINGS = 20;

function isLayoutContainer(el: Element): boolean {
	const display = getComputedStyle(el).display;
	return (
		display === "flex" ||
		display === "inline-flex" ||
		display === "grid" ||
		display === "inline-grid"
	);
}

function getSiblingInconsistencies(target: Element): Inconsistency[] {
	const parent = target.parentElement;
	if (!parent || parent.children.length < 2) return [];
	if (!isLayoutContainer(parent)) return [];
	const children = Array.from(parent.children);
	const capped = children.slice(0, MAX_SIBLINGS);
	const siblingModels = capped.map((child) => getSpacingModel(child));
	return detectInconsistencies(siblingModels);
}

function onMouseMove(event: MouseEvent) {
	if (rafId !== null) return;
	rafId = requestAnimationFrame(() => {
		rafId = null;
		if (!enabled || frozenElement) return;
		const target = event.target as Element;
		if (isOverlayElement(target)) return;
		const model = getSpacingModel(target);
		const inconsistencies = getSiblingInconsistencies(target);
		renderOverlays(model, settings, inconsistencies);
	});
}

function onClick(event: MouseEvent) {
	if (!enabled) return;
	const target = event.target as Element;
	if (isOverlayElement(target)) return;

	if (frozenElement === target) {
		// Unfreeze
		frozenElement = null;
	} else {
		// Freeze on new element
		frozenElement = target;
		const model = getSpacingModel(target);
		const inconsistencies = getSiblingInconsistencies(target);
		renderOverlays(model, settings, inconsistencies);
	}
}

function onKeyDown(event: KeyboardEvent) {
	if (event.key === "Escape" && enabled) {
		enabled = false;
		settings.enabled = false;
		frozenElement = null;
		removeOverlays();
	}
}

function onMouseOut(event: MouseEvent) {
	if (!enabled || frozenElement) return;
	const related = event.relatedTarget as Element | null;
	if (!related || related === document.documentElement) {
		removeOverlays();
	}
}

document.addEventListener("mousemove", onMouseMove, true);
document.addEventListener("click", onClick, true);
document.addEventListener("keydown", onKeyDown, true);
document.addEventListener("mouseout", onMouseOut, true);

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
	if (message.type === "toggle") {
		enabled = !enabled;
		settings.enabled = enabled;
		if (!enabled) {
			frozenElement = null;
			removeOverlays();
		}
		sendResponse({ enabled });
	}
	if (message.type === "getState") {
		sendResponse({ enabled, settings });
	}
	if (message.type === "updateSettings") {
		Object.assign(settings, message.settings);
		if (message.settings.enabled !== undefined) {
			enabled = message.settings.enabled;
		}
		sendResponse({ ok: true });
	}
});
