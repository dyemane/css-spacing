# CSS Spacing Inspector

Chrome extension -- hover over any element to see margin, padding, and gap overlays with pixel values.

## Stack

- Preact 10 (UI framework for popup)
- Vite 6 (bundler, watch mode for dev)
- TypeScript 5.7 (strict mode)
- Chrome MV3 (Manifest V3 extension)
- Biome (linting + formatting)
- Vitest (unit tests)

## Code Style

- Tabs for indentation
- Double quotes
- Semicolons always
- Biome handles formatting -- run `npm run lint:fix` before committing

## Architecture

MV3 Chrome extension with three layers:

- **Content script** (`src/content/`) -- injected on all pages, handles mouse events and renders overlays
- **Popup** (`src/popup/`) -- toggle on/off, settings (overlay opacity, show values, snap to grid)
- **Lib** (`src/lib/`) -- spacing calculation and overlay geometry (pure functions, fully testable)

### File Structure

```
src/
├── content/
│   ├── inspector.ts          # Entry point: mousemove/click listeners, toggle
│   ├── overlay.ts            # Create/position/remove overlay DOM elements
│   └── styles.css            # Overlay styling (margin=orange, padding=green, gap=blue)
├── popup/
│   ├── index.html
│   ├── index.tsx             # Preact render entry
│   ├── App.tsx               # Toggle switch + settings
│   └── styles/
│       └── popup.css
├── lib/
│   ├── spacing.ts            # getComputedStyle -> SpacingModel
│   ├── geometry.ts           # Calculate overlay rects relative to viewport
│   └── types.ts              # SpacingModel, OverlayRect, Settings
└── __tests__/
    ├── spacing.test.ts
    └── geometry.test.ts
```

### Data Flow

1. User hovers over element
2. `inspector.ts` captures `mousemove` -> calls `spacing.ts` to parse `getComputedStyle()`
3. `spacing.ts` returns a `SpacingModel` with margin/padding/gap values (top/right/bottom/left)
4. `overlay.ts` creates positioned `<div>` elements around the target with color-coded backgrounds
5. Each overlay div has a label showing the px value
6. On `mouseout`, overlays are removed

### Key Types

All types live in `src/lib/types.ts`:

```typescript
interface SpacingModel {
	margin: BoxSides;
	padding: BoxSides;
	gap: { row: number; column: number } | null; // only for flex/grid containers
	boundingRect: DOMRect;
}

interface BoxSides {
	top: number;
	right: number;
	bottom: number;
	left: number;
}

interface OverlayRect {
	type: "margin" | "padding" | "gap";
	side: "top" | "right" | "bottom" | "left";
	x: number;
	y: number;
	width: number;
	height: number;
	value: number;
}

interface Settings {
	enabled: boolean;
	showValues: boolean;
	opacity: number;
	showGap: boolean;
}

type MessageType =
	| { type: "toggle" }
	| { type: "getState" }
	| { type: "updateSettings"; settings: Partial<Settings> };
```

## Content Script: inspector.ts

Entry point injected on all pages. This is the main orchestrator.

### Responsibilities

- Listen for `mousemove` with debounce (16ms / 60fps frame budget)
- On each move: `getSpacingModel(event.target)` -> `renderOverlays(model)`
- Maintain state: `enabled` (toggled from popup via `chrome.runtime.onMessage`)
- Clicking an element freezes the overlay (click again or click elsewhere to unfreeze)
- ESC key disables inspector entirely
- Ignore events on the overlay container itself (check `event.target` ancestry)

### Message Handling

```typescript
chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
	if (message.type === "toggle") {
		enabled = !enabled;
		if (!enabled) removeOverlays();
		sendResponse({ enabled });
	}
	if (message.type === "getState") {
		sendResponse({ enabled });
	}
	if (message.type === "updateSettings") {
		Object.assign(settings, message.settings);
		sendResponse({ ok: true });
	}
});
```

### Debounce Implementation

Use `requestAnimationFrame` for smooth 60fps debounce rather than `setTimeout`:

```typescript
let rafId: number | null = null;

function onMouseMove(event: MouseEvent) {
	if (rafId !== null) return;
	rafId = requestAnimationFrame(() => {
		rafId = null;
		if (!enabled) return;
		const target = event.target as Element;
		if (isOverlayElement(target)) return;
		const model = getSpacingModel(target);
		renderOverlays(model);
	});
}
```

### Freeze Behavior

- Track `frozenElement: Element | null`
- On click: if `frozenElement === null`, freeze current target. If clicking same element, unfreeze. If clicking different element, freeze new one.
- While frozen, `mousemove` still highlights other elements but a secondary "frozen" overlay persists on the locked element.

## Content Script: overlay.ts

Creates and manages overlay DOM elements.

### Container

- Create `<div id="css-spacing-overlays">` appended to `document.body`
- Set `pointer-events: none`, `position: fixed`, `z-index: 2147483647` (max)
- Use Shadow DOM to isolate styles: `container.attachShadow({ mode: "closed" })`

### Overlay Elements

Each spacing value gets its own absolutely positioned `<div>`:

- **Margin**: `rgba(255, 165, 0, opacity)` -- orange
- **Padding**: `rgba(0, 128, 0, opacity)` -- green
- **Gap**: `rgba(0, 100, 255, opacity)` -- blue

Each overlay div contains a `<span>` label showing the pixel value (e.g., "8px"):

- Font: 10px monospace, white text with dark background
- Only shown if `settings.showValues` is true
- Only shown if the value is > 0
- Centered within the overlay rect

### Functions

```typescript
// Remove all overlays from the container
export function removeOverlays(): void;

// Render overlays for a SpacingModel
export function renderOverlays(model: SpacingModel, settings: Settings): void;

// Check if an element is part of the overlay system
export function isOverlayElement(el: Element): boolean;
```

### Performance Considerations

- Reuse the container element across renders -- only clear children
- Avoid creating overlays for 0px values
- Use `transform` instead of `top/left` for GPU-accelerated positioning
- Batch DOM writes -- build all elements in a DocumentFragment, then append once

## Lib: spacing.ts

Parse `getComputedStyle()` into a `SpacingModel`. This module is pure (no DOM mutation) and fully testable.

### Main Function

```typescript
export function getSpacingModel(element: Element): SpacingModel {
	const style = getComputedStyle(element);
	const rect = element.getBoundingClientRect();

	return {
		margin: {
			top: parseFloat(style.marginTop),
			right: parseFloat(style.marginRight),
			bottom: parseFloat(style.marginBottom),
			left: parseFloat(style.marginLeft),
		},
		padding: {
			top: parseFloat(style.paddingTop),
			right: parseFloat(style.paddingRight),
			bottom: parseFloat(style.paddingBottom),
			left: parseFloat(style.paddingLeft),
		},
		gap: parseGap(style),
		boundingRect: rect,
	};
}
```

### Gap Detection

```typescript
function parseGap(style: CSSStyleDeclaration): SpacingModel["gap"] {
	const display = style.display;
	const isFlexOrGrid =
		display === "flex" ||
		display === "inline-flex" ||
		display === "grid" ||
		display === "inline-grid";

	if (!isFlexOrGrid) return null;

	const rowGap = parseFloat(style.rowGap) || 0;
	const columnGap = parseFloat(style.columnGap) || 0;

	if (rowGap === 0 && columnGap === 0) return null;

	return { row: rowGap, column: columnGap };
}
```

### Edge Cases

- `margin: auto` -- `getComputedStyle` resolves this to the computed pixel value, so `parseFloat` works
- Negative margins -- these are valid CSS; preserve the sign, overlay.ts should handle positioning
- `gap: normal` -- `parseFloat("normal")` returns `NaN`, fall through to `|| 0`
- Collapsed margins -- `getComputedStyle` returns the declared value, not the collapsed value. This is a known limitation; document it but do not try to compute collapsed margins.

## Lib: geometry.ts

Convert a `SpacingModel` into positioned `OverlayRect[]` for overlay.ts to render.

### Margin Rects (outside the bounding box)

```typescript
// Top margin: sits above the element
{
	type: "margin", side: "top",
	x: rect.left - margin.left,
	y: rect.top - margin.top,
	width: rect.width + margin.left + margin.right,
	height: margin.top,
	value: margin.top,
}

// Right margin: sits to the right
{
	type: "margin", side: "right",
	x: rect.right,
	y: rect.top,
	width: margin.right,
	height: rect.height,
	value: margin.right,
}

// Bottom margin: sits below
{
	type: "margin", side: "bottom",
	x: rect.left - margin.left,
	y: rect.bottom,
	width: rect.width + margin.left + margin.right,
	height: margin.bottom,
	value: margin.bottom,
}

// Left margin: sits to the left
{
	type: "margin", side: "left",
	x: rect.left - margin.left,
	y: rect.top,
	width: margin.left,
	height: rect.height,
	value: margin.left,
}
```

### Padding Rects (inside the bounding box)

```typescript
// Top padding: strip at top of element
{
	type: "padding", side: "top",
	x: rect.left,
	y: rect.top,
	width: rect.width,
	height: padding.top,
	value: padding.top,
}

// Right padding: strip at right of element
{
	type: "padding", side: "right",
	x: rect.right - padding.right,
	y: rect.top + padding.top,
	width: padding.right,
	height: rect.height - padding.top - padding.bottom,
	value: padding.right,
}

// Bottom padding: strip at bottom
{
	type: "padding", side: "bottom",
	x: rect.left,
	y: rect.bottom - padding.bottom,
	width: rect.width,
	height: padding.bottom,
	value: padding.bottom,
}

// Left padding: strip at left
{
	type: "padding", side: "left",
	x: rect.left,
	y: rect.top + padding.top,
	width: padding.left,
	height: rect.height - padding.top - padding.bottom,
	value: padding.left,
}
```

### Gap Rects

Gap visualization is more complex -- it requires iterating the children of the flex/grid container:

1. Get all direct children of the hovered element
2. For each pair of adjacent children, compute the space between them
3. Create an overlay rect filling that gap space
4. Use `column` gap for horizontal gaps (flex-direction: row) and `row` gap for vertical gaps

This is a stretch feature. For v0.1, show gap values in the overlay label but skip between-children visualization. Just highlight the container with a gap indicator.

### Main Function

```typescript
export function computeOverlayRects(model: SpacingModel): OverlayRect[] {
	const rects: OverlayRect[] = [];
	const { margin, padding, gap, boundingRect: rect } = model;

	// Add margin rects (skip if value is 0)
	if (margin.top !== 0) rects.push(/* top margin rect */);
	if (margin.right !== 0) rects.push(/* right margin rect */);
	if (margin.bottom !== 0) rects.push(/* bottom margin rect */);
	if (margin.left !== 0) rects.push(/* left margin rect */);

	// Add padding rects (skip if value is 0)
	if (padding.top !== 0) rects.push(/* top padding rect */);
	if (padding.right !== 0) rects.push(/* right padding rect */);
	if (padding.bottom !== 0) rects.push(/* bottom padding rect */);
	if (padding.left !== 0) rects.push(/* left padding rect */);

	// Gap indicator (v0.1: label only, no between-child overlays)

	return rects;
}
```

## Popup

Simple Preact UI for toggling the inspector and adjusting settings.

### popup/index.html

```html
<!DOCTYPE html>
<html lang="en">
<head>
	<meta charset="UTF-8" />
	<meta name="viewport" content="width=device-width, initial-scale=1.0" />
	<title>CSS Spacing Inspector</title>
	<link rel="stylesheet" href="./styles/popup.css" />
</head>
<body>
	<div id="app"></div>
	<script type="module" src="./index.tsx"></script>
</body>
</html>
```

### popup/App.tsx

```tsx
import { useEffect, useState } from "preact/hooks";
import type { Settings } from "../lib/types";

const DEFAULT_SETTINGS: Settings = {
	enabled: false,
	showValues: true,
	opacity: 0.3,
	showGap: true,
};

export function App() {
	const [settings, setSettings] = useState<Settings>(DEFAULT_SETTINGS);

	useEffect(() => {
		// Load settings from chrome.storage.local
		chrome.storage.local.get("settings", (result) => {
			if (result.settings) setSettings(result.settings);
		});
		// Query content script for current enabled state
		chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
			if (tabs[0]?.id) {
				chrome.tabs.sendMessage(tabs[0].id, { type: "getState" }, (res) => {
					if (res) setSettings((s) => ({ ...s, enabled: res.enabled }));
				});
			}
		});
	}, []);

	const toggle = () => {
		chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
			if (tabs[0]?.id) {
				chrome.tabs.sendMessage(tabs[0].id, { type: "toggle" }, (res) => {
					if (res) setSettings((s) => ({ ...s, enabled: res.enabled }));
				});
			}
		});
	};

	const updateSetting = <K extends keyof Settings>(key: K, value: Settings[K]) => {
		const next = { ...settings, [key]: value };
		setSettings(next);
		chrome.storage.local.set({ settings: next });
		chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
			if (tabs[0]?.id) {
				chrome.tabs.sendMessage(tabs[0].id, {
					type: "updateSettings",
					settings: { [key]: value },
				});
			}
		});
	};

	return (
		<div class="popup">
			<h1>CSS Spacing</h1>
			<label class="toggle-row">
				<span>Inspect</span>
				<input type="checkbox" checked={settings.enabled} onChange={toggle} />
			</label>
			<label class="setting-row">
				<span>Show values</span>
				<input
					type="checkbox"
					checked={settings.showValues}
					onChange={(e) => updateSetting("showValues", (e.target as HTMLInputElement).checked)}
				/>
			</label>
			<label class="setting-row">
				<span>Show gap</span>
				<input
					type="checkbox"
					checked={settings.showGap}
					onChange={(e) => updateSetting("showGap", (e.target as HTMLInputElement).checked)}
				/>
			</label>
			<label class="setting-row">
				<span>Opacity</span>
				<input
					type="range"
					min="0.1"
					max="0.5"
					step="0.05"
					value={settings.opacity}
					onInput={(e) => updateSetting("opacity", parseFloat((e.target as HTMLInputElement).value))}
				/>
			</label>
		</div>
	);
}
```

### popup/styles/popup.css

- Width: 240px, padding: 12px
- Dark background (#1e1e2e), light text (#cdd6f4)
- Toggle uses accent-color for the checkbox
- Clean, minimal UI -- no heavy frameworks

### popup/index.tsx

```tsx
import { render } from "preact";
import { App } from "./App";

render(<App />, document.getElementById("app")!);
```

## Content Script: styles.css

```css
#css-spacing-overlays {
	position: fixed;
	top: 0;
	left: 0;
	width: 100%;
	height: 100%;
	pointer-events: none;
	z-index: 2147483647;
}

.csi-overlay {
	position: absolute;
	pointer-events: none;
	display: flex;
	align-items: center;
	justify-content: center;
}

.csi-overlay--margin {
	background: rgba(255, 165, 0, var(--csi-opacity, 0.3));
}

.csi-overlay--padding {
	background: rgba(0, 128, 0, var(--csi-opacity, 0.3));
}

.csi-overlay--gap {
	background: rgba(0, 100, 255, var(--csi-opacity, 0.3));
}

.csi-label {
	font: 10px/1 "SF Mono", "Cascadia Code", "Fira Code", monospace;
	color: #fff;
	background: rgba(0, 0, 0, 0.75);
	padding: 1px 4px;
	border-radius: 2px;
	white-space: nowrap;
	pointer-events: none;
}
```

Note: since overlay.ts should use Shadow DOM, these styles will be injected inside the shadow root rather than relying on the content script CSS file in the manifest. The `styles.css` file imported in the content script entry point should be the shadow root stylesheet.

## Inconsistency Detection (Stretch Goal -- Phase 2)

Flag spacing inconsistencies between sibling elements:

1. When an element is hovered, also check its siblings (children of the same parent)
2. Compute spacing for each sibling
3. Compare margin/padding values across siblings
4. If values differ by more than a configurable threshold (default: 2px), show a warning indicator
5. Warning: small dot or icon at the corner of the inconsistent element
6. Tooltip on the warning: "Inconsistent: 8px vs 12px margin-top among siblings"

Implementation approach:
- New function in `spacing.ts`: `getInconsistencies(parent: Element): Inconsistency[]`
- New type: `Inconsistency { element: Element; property: string; value: number; siblingValue: number }`
- Render warnings in `overlay.ts` alongside spacing overlays

Do NOT implement this in v0.1. Scaffold the types and add a TODO comment.

## Build Order

Implement files in this order to minimize broken imports:

1. `src/lib/types.ts` -- all interfaces and type exports
2. `src/lib/spacing.ts` + `src/__tests__/spacing.test.ts` -- core getComputedStyle parsing
3. `src/lib/geometry.ts` + `src/__tests__/geometry.test.ts` -- overlay rect calculation
4. `src/content/styles.css` -- overlay colors and label styling
5. `src/content/overlay.ts` -- DOM element creation/removal using Shadow DOM
6. `src/content/inspector.ts` -- mouse event handling, toggle, freeze, ESC
7. `src/popup/styles/popup.css` -- popup styling
8. `src/popup/index.html` -- popup HTML shell
9. `src/popup/index.tsx` -- Preact render entry
10. `src/popup/App.tsx` -- toggle UI with settings
11. Wire up messaging between popup and content script (already outlined in inspector.ts)
12. Copy `manifest.json` to `dist/` as part of build (add a vite plugin or postbuild script)
13. `npm run build` + load `dist/` as unpacked extension in Chrome + manual test

## Testing Strategy

### Unit Tests (Vitest)

- `spacing.test.ts` -- mock `getComputedStyle()` and `getBoundingClientRect()`, verify SpacingModel output for:
  - Element with all margins/padding set
  - Element with zero values (should still return 0, not undefined)
  - Flex container with gap
  - Grid container with row-gap and column-gap
  - Non-flex/grid element (gap should be null)
  - Negative margin values
  - `margin: auto` resolved values

- `geometry.test.ts` -- given a SpacingModel, verify overlay rect positions and sizes:
  - All four margin sides produce correct coordinates
  - All four padding sides produce correct coordinates
  - Zero values are excluded from the output array
  - Negative margins produce rects with correct (negative) offsets

### Manual Testing Checklist

- Load on a simple flexbox layout page -- verify gap detection
- Load on a CSS Grid page -- verify gap detection
- Test on a site with lots of nesting (e.g., GitHub) -- verify performance
- Test freeze/unfreeze behavior
- Test ESC to disable
- Test popup toggle syncs with content script state
- Verify overlays do not intercept mouse events
- Verify overlays match Chrome DevTools box model values

## Chrome APIs Used

- `chrome.runtime.onMessage` / `sendMessage` -- popup to content communication
- `chrome.tabs.query` + `chrome.tabs.sendMessage(tabId, msg)` -- popup -> content script
- `chrome.storage.local.get` / `set` -- persist settings across sessions
- Content script injection via `manifest.json` content_scripts array

## Permissions

- `activeTab` -- access current tab for messaging
- `storage` -- persist settings
- Content scripts on `<all_urls>` -- inject overlay on all pages

## Build and Distribution

### Dev Workflow

```bash
npm run dev          # vite build --watch -- rebuilds on file changes
# Open chrome://extensions, enable Developer Mode, Load Unpacked -> dist/
# Changes rebuild automatically, click the refresh icon on the extension card
```

### Production Build

```bash
npm run build        # tsc --noEmit && vite build
```

### Packaging

The `manifest.json` in the project root needs to be copied to `dist/` after build. Add a vite `closeBundle` plugin or a postbuild script:

```typescript
// In vite.config.ts, add to plugins array:
{
	name: "copy-manifest",
	closeBundle() {
		copyFileSync("manifest.json", "dist/manifest.json");
		// Also copy public/icons/ to dist/icons/
		cpSync("public/icons", "dist/icons", { recursive: true });
	},
}
```

### Loading in Chrome

1. `npm run build`
2. Open `chrome://extensions`
3. Enable "Developer mode" (top right)
4. Click "Load unpacked"
5. Select the `dist/` directory
6. Navigate to any page -- the extension is active
7. Click the extension icon to open the popup and toggle inspection
