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
- **Popup** (`src/popup/`) -- toggle on/off, settings (show values, show gap, inconsistencies, opacity)
- **Lib** (`src/lib/`) -- spacing calculation and overlay geometry (pure functions, fully testable)

### File Structure

```
src/
├── content/
│   ├── inspector.ts          # Entry point: mousemove/click listeners, toggle, sibling detection
│   ├── overlay.ts            # Create/position/remove overlay DOM elements + warning badges
│   └── styles.css            # Overlay styling (margin=orange, padding=green, gap=blue, warning=red)
├── popup/
│   ├── index.html
│   ├── index.tsx             # Preact render entry
│   ├── App.tsx               # Toggle switch + settings
│   └── styles/
│       └── popup.css
├── lib/
│   ├── spacing.ts            # getComputedStyle -> SpacingModel
│   ├── geometry.ts           # Calculate overlay rects relative to viewport
│   ├── inconsistency.ts      # Pure detection: find spacing outliers among siblings
│   └── types.ts              # SpacingModel, OverlayRect, Settings, Inconsistency
└── __tests__/
    ├── spacing.test.ts
    ├── geometry.test.ts
    └── inconsistency.test.ts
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
	childRects: DOMRect[];
	flexDirection: "row" | "column" | null;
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
	showInconsistencies: boolean; // per-tab only, never persisted to storage
}

interface Inconsistency {
	childIndex: number;      // index among siblings
	property: string;        // "margin-top", "padding-left", etc.
	value: number;           // this sibling's value
	expectedValue: number;   // the mode (most common) value
	rect: DOMRect;           // bounding rect for positioning the warning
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
- **Warning**: `rgba(220, 38, 38, 0.9)` -- red (inconsistency badges)

Each overlay div contains a `<span>` label showing the pixel value (e.g., "8px"):

- Font: 10px monospace, white text with dark background
- Only shown if `settings.showValues` is true
- Only shown if the value is > 0
- Centered within the overlay rect

### Functions

```typescript
// Remove all overlays from the container
export function removeOverlays(): void;

// Render overlays for a SpacingModel, optionally with inconsistency warning badges
export function renderOverlays(model: SpacingModel, settings: Settings, inconsistencies?: Inconsistency[]): void;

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

Gap visualization iterates children of flex/grid containers:

1. Get all direct children via `childRects` on the SpacingModel
2. Group children into rows (for flex-direction: row) or columns (for flex-direction: column) based on position
3. For each pair of adjacent children in the same row/column, create a column-gap or row-gap rect
4. For each pair of adjacent rows/columns, create a row-gap or column-gap rect spanning the full extent
5. Skip gap rects where children overlap (width or height <= 0)

Handles: single-direction flex, wrapped flex (both row and column), and CSS Grid.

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

Settings: Inspect toggle, Show values, Show gap, Inconsistencies, Opacity slider.

`updateSetting` sends the value to the active tab's content script and persists to `chrome.storage.local` -- except `enabled` and `showInconsistencies`, which are per-tab only and never written to storage. The popup also strips these when loading from storage on init.

Includes a "Support this extension" link to Buy Me a Coffee in the footer.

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

.csi-overlay--warning {
	background: rgba(220, 38, 38, 0.9);
	border-radius: 3px;
	padding: 2px 5px;
	width: auto;
	height: auto;
}

.csi-overlay--warning .csi-label {
	font-size: 9px;
	background: none;
	padding: 0;
}
```

Styles are injected inside a closed Shadow DOM root via Vite's `?inline` CSS import, keeping them isolated from page styles.

## Inconsistency Detection

Detects spacing inconsistencies between sibling elements inside flex/grid containers.

### How It Works

1. When hovering an element, check if its parent is a flex or grid container
2. If so, compute `SpacingModel` for each sibling (capped at 20 for performance)
3. For each of 8 properties (margin-top/right/bottom/left, padding-top/right/bottom/left), find the mode value using threshold-grouped clustering
4. Flag siblings whose value deviates from the mode by more than the threshold (default: 2px)
5. Render red warning badges at the top-right corner of each inconsistent element

### Key Design Decisions

- **Flex/grid only** -- only runs on children of flex or grid containers. Regular document flow siblings (headings, paragraphs, divs) naturally have different spacing, which would produce false positives.
- **Per-tab, not persisted** -- both `enabled` and `showInconsistencies` default to `false` on every new tab. The popup toggle sends them to the content script but does NOT save them to `chrome.storage.local`. Only `showValues`, `showGap`, and `opacity` are persisted.
- **Threshold grouping** -- values within 2px of each other are grouped before computing the mode. This handles sub-pixel rounding (e.g., 8px and 8.5px are treated as the same value).

### Files

- `src/lib/inconsistency.ts` -- pure `detectInconsistencies(siblings, threshold)` function, no DOM dependency
- `src/content/inspector.ts` -- `getSiblingInconsistencies()` helper with `isLayoutContainer()` guard
- `src/content/overlay.ts` -- renders `.csi-overlay--warning` badges, stacked vertically (18px offset) for multiple issues on the same element
- `src/content/styles.css` -- `.csi-overlay--warning` styles
- `src/__tests__/inconsistency.test.ts` -- 9 unit tests

### Badge Format

```
8px ≠ 12px margin-top
```

Shows the element's value vs the expected mode value, plus the property name.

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
  - Gap rects for flex row/column, wrapped flex, and grid

- `inconsistency.test.ts` -- pure function tests with mock SpacingModels:
  - All siblings match -- returns empty
  - Difference below threshold -- returns empty
  - One outlier flagged with correct property/values
  - Single child -- returns empty
  - Mixed properties -- only inconsistent ones flagged
  - Threshold grouping handles sub-pixel rounding

### Manual Testing

`test-page.html` has visual test scenarios for both gap overlays and inconsistency detection. Serve it locally and load the extension:

```bash
python3 -m http.server 3334    # then open http://localhost:3334/test-page.html
```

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

```bash
npm run package      # tsc + vite build + zip dist/ into css-spacing-inspector.zip
```

### Loading in Chrome

1. `npm run build`
2. Open `chrome://extensions`
3. Enable "Developer mode" (top right)
4. Click "Load unpacked"
5. Select the `dist/` directory
6. Navigate to any page -- the extension is active
7. Click the extension icon to open the popup and toggle inspection

## Publishing

### Chrome Web Store

1. Bump version in both `manifest.json` and `package.json`
2. Run `npm run package` -- produces `css-spacing-inspector.zip`
3. Upload zip to [Chrome Web Store Developer Dashboard](https://chrome.google.com/webstore/devconsole)
4. Copy listing description from `store/listing.md`
5. Upload screenshots from `store/screenshots/` (1280x800 @2x)
6. Set category: Developer Tools
7. Submit for review

### Store Assets

- `store/listing.md` -- long description for the Chrome Web Store detail page
- `store/screenshots/` -- 5 screenshots at 1280x800:
  - `01-margin-padding.png` -- margin + padding overlays with px labels
  - `02-gap-visualization.png` -- blue gap overlays between flex children
  - `03-click-to-copy.png` -- frozen overlays showing click-to-inspect
  - `04-inconsistency-detection.png` -- red warning badges on outlier elements
  - `05-popup-settings.png` -- popup UI with toggle and settings
- `store/promo-small.png` -- 440x280 small promo tile
- `store/promo-marquee.png` -- 1400x560 marquee promo tile
- `store/generate-screenshots.mjs` -- Playwright script to regenerate screenshots

### Version Bumping

Update version in two files:
- `manifest.json` -- `"version": "X.Y.Z"` (Chrome reads this)
- `package.json` -- `"version": "X.Y.Z"` (keep in sync)
