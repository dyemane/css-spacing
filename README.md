# CSS Spacing Inspector

Chrome extension that overlays margin (orange), padding (green), and gap (blue) measurements on any element you hover over. Like the DevTools box model, but always-on during inspection.

## Features

- **Color-coded overlays** — orange for margin, green for padding, blue for gap
- **Pixel value labels** — see exact spacing values at a glance
- **Click to copy** — click any label to copy the CSS value
- **Gap visualization** — detects flex/grid containers and shows row-gap and column-gap
- **Inconsistency detection** — flags spacing outliers among sibling elements
- **Customizable** — toggle values, gap, opacity from the popup

## Stack

Preact + Vite + TypeScript + MV3 + Biome + Vitest

## Setup

```bash
npm install
npm run dev       # watch mode — rebuilds on file changes
npm run build     # production build
npm run package   # build + zip for Chrome Web Store
```

Load `dist/` as an unpacked extension in Chrome at `chrome://extensions`.

## Privacy

This extension collects no data. All computation happens locally in your browser. No network requests, no analytics, no tracking.
