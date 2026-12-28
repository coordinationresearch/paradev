import fs from "node:fs";
import path from "node:path";
import { getTemplatePath } from "./config";
import { APP_HOME_DIR_NAME, getHooksDir } from "./paths";
import { writeFileIfChanged } from "./write-file-if-changed";

export const NOTIFY_SCRIPT_NAME = "notify.sh";
export const NOTIFY_SCRIPT_MARKER = "# Superset agent notification hook v27";

export function getNotifyScriptPath(): string {
	return path.join(getHooksDir(), NOTIFY_SCRIPT_NAME);
}

export function getNotifyScriptContent(): string {
	const template = fs.readFileSync(
		getTemplatePath("notify-hook.template.sh"),
		"utf-8",
	);
	return template
		.replaceAll("{{MARKER}}", NOTIFY_SCRIPT_MARKER)
		.replaceAll("{{APP_HOME_DIR_NAME}}", APP_HOME_DIR_NAME);
}

export function createNotifyScript(): void {
	const notifyPath = getNotifyScriptPath();
	const script = getNotifyScriptContent();
	const changed = writeFileIfChanged(notifyPath, script, 0o755);
	(changed ? console.log : console.debug)(
		`[agent-setup] ${changed ? "Updated" : "Verified"} notify hook`,
	);
}

function markerVersion(script: string): number | null {
	const found = script.match(/^# Superset agent notification hook v(\d+)$/m);
	return found ? Number(found[1]) : null;
}

/**
 * Fleet: Paradev Fleet's terminals run the hooks in the official app's home,
 * where only the official app wrote them, so a fix to the script never reached
 * a Mac that no longer opens it. Replaces only an older script of ours: that
 * app may be ahead of this build, and one without a marker is someone's own.
 */
export function updateNotifyScriptIn(homeDir: string): boolean {
	const notifyPath = path.join(homeDir, "hooks", NOTIFY_SCRIPT_NAME);
	if (fs.existsSync(notifyPath)) {
		const installed = markerVersion(fs.readFileSync(notifyPath, "utf-8"));
		const ours = markerVersion(NOTIFY_SCRIPT_MARKER) ?? 0;
		if (installed === null || installed >= ours) return false;
	}
	fs.mkdirSync(path.dirname(notifyPath), { recursive: true });
	return writeFileIfChanged(notifyPath, getNotifyScriptContent(), 0o755);
}
