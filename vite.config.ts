import { copyFileSync, cpSync, existsSync, mkdirSync } from "node:fs";
import { resolve } from "node:path";
import preact from "@preact/preset-vite";
import { defineConfig } from "vite";

export default defineConfig({
	plugins: [
		preact(),
		{
			name: "copy-extension-files",
			closeBundle() {
				copyFileSync("manifest.json", "dist/manifest.json");
				if (existsSync("public/icons")) {
					mkdirSync("dist/icons", { recursive: true });
					cpSync("public/icons", "dist/icons", { recursive: true });
				}
			},
		},
	],
	base: "./",
	build: {
		outDir: "dist",
		emptyOutDir: true,
		rollupOptions: {
			input: {
				popup: resolve(__dirname, "src/popup/index.html"),
				content: resolve(__dirname, "src/content/inspector.ts"),
			},
			output: {
				entryFileNames: "assets/[name].js",
				chunkFileNames: "assets/[name].js",
				assetFileNames: "assets/[name].[ext]",
			},
		},
		assetsInlineLimit: 0,
	},
});
