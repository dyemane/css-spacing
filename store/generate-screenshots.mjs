/**
 * Generate Chrome Web Store screenshots using Playwright.
 *
 * Usage: node store/generate-screenshots.mjs
 *
 * Serves test-page.html, injects the content script with stubbed chrome APIs,
 * triggers overlays via mouse events, and captures 1280x800 screenshots.
 */

import { chromium } from "playwright";
import { createServer } from "node:http";
import { readFileSync } from "node:fs";
import { resolve, extname, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dirname, "..");

// Simple static file server
function startServer(port) {
	const mimeTypes = {
		".html": "text/html",
		".js": "application/javascript",
		".css": "text/css",
		".png": "image/png",
		".json": "application/json",
	};

	const server = createServer((req, res) => {
		const filePath = resolve(ROOT, req.url === "/" ? "test-page.html" : req.url.slice(1));
		try {
			const data = readFileSync(filePath);
			const ext = extname(filePath);
			res.writeHead(200, { "Content-Type": mimeTypes[ext] || "application/octet-stream" });
			res.end(data);
		} catch {
			res.writeHead(404);
			res.end("Not found");
		}
	});

	return new Promise((resolve) => {
		server.listen(port, () => resolve(server));
	});
}

// Chrome API stubs so content script doesn't crash
const CHROME_STUBS = `
window.chrome = {
	storage: {
		local: {
			get: (key, cb) => cb({}),
			set: (obj, cb) => cb && cb(),
		},
	},
	runtime: {
		onMessage: {
			addListener: () => {},
		},
		sendMessage: () => {},
	},
};
`;

async function main() {
	const port = 3345;
	const server = await startServer(port);
	const baseUrl = `http://localhost:${port}`;

	const contentScript = readFileSync(resolve(ROOT, "dist/assets/content.js"), "utf-8");

	const browser = await chromium.launch();
	const context = await browser.newContext({
		viewport: { width: 1280, height: 800 },
		deviceScaleFactor: 2,
	});

	const outDir = resolve(__dirname, "screenshots");

	try {
		// --- Screenshot 1: Margin + Padding overlays ---
		{
			const page = await context.newPage();
			await page.goto(baseUrl);
			await page.addStyleTag({ content: "body { background: #f8fafc; }" });

			// Inject chrome stubs + content script
			await page.evaluate(CHROME_STUBS);
			await page.evaluate(contentScript);

			// Enable the inspector
			await page.evaluate(() => {
				document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" })); // reset
			});
			await page.evaluate(`
				// Enable inspector by simulating the toggle message handler
				document.querySelectorAll('.csi-overlay, #css-spacing-overlays').forEach(el => el.remove());
			`);
			// Directly call the internal render by hovering a box with margin+padding
			// Target the first box in .consistent-row which has margin:8px padding:12px
			const box = page.locator(".consistent-row .box").first();
			await box.scrollIntoViewIfNeeded();

			// Enable inspector by triggering toggle via chrome message simulation
			await page.evaluate(() => {
				// The content script listens on chrome.runtime.onMessage
				// But we stubbed it. Instead, directly set the internal state.
				// We need to re-inject with inspector enabled.
			});

			// Re-inject with inspector enabled from the start
			await page.evaluate(`
				// Remove old overlay container
				document.getElementById('css-spacing-overlays')?.remove();
			`);
			await page.evaluate(`
				${CHROME_STUBS}
				// Override storage to return enabled state
				window.chrome.storage.local.get = (key, cb) => cb({ settings: { enabled: true, showValues: true, opacity: 0.35, showGap: true, showInconsistencies: false } });
			`);
			await page.evaluate(contentScript);

			// Now trigger mousemove on the target element
			const boxBounds = await box.boundingBox();
			await page.mouse.move(boxBounds.x + boxBounds.width / 2, boxBounds.y + boxBounds.height / 2);
			await page.waitForTimeout(200);

			// Scroll so the section is nicely framed
			await page.evaluate(() => {
				const h1 = document.querySelector("h1:last-of-type");
				h1?.scrollIntoView({ block: "start" });
				window.scrollBy(0, -20);
			});
			await page.mouse.move(boxBounds.x + boxBounds.width / 2, boxBounds.y + boxBounds.height / 2);
			await page.waitForTimeout(200);

			await page.screenshot({ path: resolve(outDir, "01-margin-padding.png") });
			await page.close();
		}

		// --- Screenshot 2: Gap visualization ---
		{
			const page = await context.newPage();
			await page.goto(baseUrl);
			await page.evaluate(`
				${CHROME_STUBS}
				window.chrome.storage.local.get = (key, cb) => cb({ settings: { enabled: true, showValues: true, opacity: 0.35, showGap: true, showInconsistencies: false } });
			`);
			await page.evaluate(contentScript);

			// Target the flex-wrap-row container
			const container = page.locator(".flex-wrap-row");
			await container.scrollIntoViewIfNeeded();
			const bounds = await container.boundingBox();
			await page.mouse.move(bounds.x + bounds.width / 2, bounds.y + bounds.height / 2);
			await page.waitForTimeout(200);

			// Scroll to top area
			await page.evaluate(() => window.scrollTo(0, 0));
			await page.waitForTimeout(100);

			// Re-trigger hover
			const bounds2 = await container.boundingBox();
			await page.mouse.move(bounds2.x + bounds2.width / 2, bounds2.y + bounds2.height / 2);
			await page.waitForTimeout(200);

			await page.screenshot({ path: resolve(outDir, "02-gap-visualization.png") });
			await page.close();
		}

		// --- Screenshot 3: Frozen overlay (click to lock) ---
		{
			const page = await context.newPage();
			await page.goto(baseUrl);

			// Intercept attachShadow to capture the closed shadow root
			await page.evaluate(`
				const origAttach = Element.prototype.attachShadow;
				Element.prototype.attachShadow = function(opts) {
					const root = origAttach.call(this, opts);
					if (this.id === 'css-spacing-overlays') window.__csiShadow = root;
					return root;
				};
			`);

			await page.evaluate(`
				${CHROME_STUBS}
				window.chrome.storage.local.get = (key, cb) => cb({ settings: { enabled: true, showValues: true, opacity: 0.35, showGap: true, showInconsistencies: false } });
			`);
			await page.evaluate(contentScript);

			// Scroll to inconsistency section where boxes have margin+padding
			await page.evaluate(() => {
				const h2 = document.querySelectorAll("h2")[5]; // "All Consistent" section
				h2?.scrollIntoView({ block: "start" });
				window.scrollBy(0, -40);
			});
			await page.waitForTimeout(200);

			// Get fresh bounds and hover the middle box
			const box = page.locator(".consistent-row .box").nth(1);
			const boxBounds = await box.boundingBox();
			await page.mouse.move(boxBounds.x + boxBounds.width / 2, boxBounds.y + boxBounds.height / 2);
			await page.waitForTimeout(300);

			// Click to freeze overlays
			await page.mouse.click(boxBounds.x + boxBounds.width / 2, boxBounds.y + boxBounds.height / 2);
			await page.waitForTimeout(200);

			// Trigger green flash on a label via the captured shadow root
			await page.evaluate(() => {
				const shadow = window.__csiShadow;
				if (!shadow) return;
				const labels = shadow.querySelectorAll(".csi-label");
				if (labels.length > 0) {
					// Click the first label to trigger green flash
					labels[0].click();
				}
			});
			await page.waitForTimeout(80); // capture mid-green-flash

			await page.screenshot({ path: resolve(outDir, "03-click-to-copy.png") });
			await page.close();
		}

		// --- Screenshot 4: Inconsistency detection ---
		{
			const page = await context.newPage();
			await page.goto(baseUrl);
			await page.evaluate(`
				${CHROME_STUBS}
				window.chrome.storage.local.get = (key, cb) => cb({ settings: { enabled: true, showValues: true, opacity: 0.35, showGap: true, showInconsistencies: true } });
			`);
			await page.evaluate(contentScript);

			// Scroll to the inconsistency section
			await page.evaluate(() => {
				const h2 = document.querySelectorAll("h2")[7]; // Multiple Outliers
				if (h2) {
					h2.scrollIntoView({ block: "start" });
					window.scrollBy(0, -60);
				}
			});
			await page.waitForTimeout(100);

			// Hover the outlier element to trigger inconsistency warnings
			const outlier = page.locator(".inconsistent-multi .box.outlier");
			const outlierBounds = await outlier.boundingBox();
			await page.mouse.move(outlierBounds.x + outlierBounds.width / 2, outlierBounds.y + outlierBounds.height / 2);
			await page.waitForTimeout(300);

			await page.screenshot({ path: resolve(outDir, "04-inconsistency-detection.png") });
			await page.close();
		}

		// --- Screenshot 5: Popup settings ---
		{
			const page = await context.newPage();
			// Render the popup HTML at a nice size for a screenshot
			await page.goto(`${baseUrl}/dist/src/popup/index.html`);

			// Stub chrome APIs for the popup
			await page.evaluate(`
				window.chrome = {
					storage: { local: { get: (k, cb) => cb({ settings: { enabled: true, showValues: true, opacity: 0.3, showGap: true, showInconsistencies: false } }), set: () => {} } },
					runtime: { onMessage: { addListener: () => {} }, sendMessage: () => {} },
					tabs: { query: (q, cb) => cb([{ id: 1 }]), sendMessage: (id, msg, cb) => cb && cb({ enabled: true, settings: { enabled: true, showValues: true, opacity: 0.3, showGap: true, showInconsistencies: false } }) },
				};
			`);

			// Reload after stubs are set so popup reads them
			// Actually, stubs need to be set before the script runs.
			// Let's inject stubs and re-navigate with stubs as addInitScript
			await page.close();

			const popupPage = await context.newPage();
			await popupPage.addInitScript(`
				window.chrome = {
					storage: { local: { get: (k, cb) => cb({ settings: { enabled: true, showValues: true, opacity: 0.3, showGap: true, showInconsistencies: false } }), set: () => {} } },
					runtime: { onMessage: { addListener: () => {} }, sendMessage: () => {} },
					tabs: { query: (q, cb) => cb([{ id: 1 }]), sendMessage: (id, msg, cb) => cb && cb({ enabled: true, settings: { enabled: true, showValues: true, opacity: 0.3, showGap: true, showInconsistencies: false } }) },
				};
			`);
			await popupPage.goto(`${baseUrl}/dist/src/popup/index.html`);
			await popupPage.waitForTimeout(500);

			// The popup is only 240px wide. Let's render it centered on a nice background.
			await popupPage.setViewportSize({ width: 1280, height: 800 });
			await popupPage.addStyleTag({
				content: `
					html { display: flex; align-items: center; justify-content: center; min-height: 100vh; background: #0f0f23; }
					body { border-radius: 12px; overflow: hidden; box-shadow: 0 25px 50px rgba(0,0,0,0.5); }
				`,
			});
			await popupPage.waitForTimeout(200);

			await popupPage.screenshot({ path: resolve(outDir, "05-popup-settings.png") });
			await popupPage.close();
		}

		console.log("Screenshots generated in store/screenshots/");
	} finally {
		await browser.close();
		server.close();
	}
}

main().catch((err) => {
	console.error(err);
	process.exit(1);
});
