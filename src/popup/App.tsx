import { useEffect, useState } from "preact/hooks";
import type { Settings } from "../lib/types.js";

const DEFAULT_SETTINGS: Settings = {
	enabled: false,
	showValues: true,
	opacity: 0.3,
	showGap: true,
	showInconsistencies: false,
};

export function App() {
	const [settings, setSettings] = useState<Settings>(DEFAULT_SETTINGS);

	useEffect(() => {
		chrome.storage.local.get("settings", (result) => {
			if (result.settings) {
				const {
					showInconsistencies: _,
					enabled: __,
					...persisted
				} = result.settings;
				setSettings((s) => ({ ...s, ...persisted }));
			}
		});
		chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
			if (tabs[0]?.id) {
				chrome.tabs.sendMessage(tabs[0].id, { type: "getState" }, (res) => {
					if (chrome.runtime.lastError) return;
					if (res?.settings) setSettings(res.settings);
					else if (res) setSettings((s) => ({ ...s, enabled: res.enabled }));
				});
			}
		});
	}, []);

	const toggle = () => {
		chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
			if (tabs[0]?.id) {
				chrome.tabs.sendMessage(tabs[0].id, { type: "toggle" }, (res) => {
					if (chrome.runtime.lastError) return;
					if (res) setSettings((s) => ({ ...s, enabled: res.enabled }));
				});
			}
		});
	};

	const updateSetting = <K extends keyof Settings>(
		key: K,
		value: Settings[K],
	) => {
		const next = { ...settings, [key]: value };
		setSettings(next);
		// enabled and showInconsistencies are per-tab only — don't persist to storage
		if (key !== "showInconsistencies" && key !== "enabled") {
			const { showInconsistencies: _, enabled: __, ...persisted } = next;
			chrome.storage.local.set({ settings: persisted });
		}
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
					onChange={(e) =>
						updateSetting("showValues", (e.target as HTMLInputElement).checked)
					}
				/>
			</label>
			<label class="setting-row">
				<span>Show gap</span>
				<input
					type="checkbox"
					checked={settings.showGap}
					onChange={(e) =>
						updateSetting("showGap", (e.target as HTMLInputElement).checked)
					}
				/>
			</label>
			<label class="setting-row">
				<span>Inconsistencies</span>
				<input
					type="checkbox"
					checked={settings.showInconsistencies}
					onChange={(e) =>
						updateSetting(
							"showInconsistencies",
							(e.target as HTMLInputElement).checked,
						)
					}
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
					onInput={(e) =>
						updateSetting(
							"opacity",
							Number.parseFloat((e.target as HTMLInputElement).value),
						)
					}
				/>
			</label>
			<div class="support-row">
				<a
					href="https://buymeacoffee.com/dyemane"
					target="_blank"
					rel="noopener noreferrer"
				>
					Support this extension
				</a>
			</div>
		</div>
	);
}
