import {
	serializePluginChange,
	setupAgentIntegrations,
	updateNotifyScriptIn,
	writeSharedDisabledAgentIds,
	writeSharedDisabledSkillIds,
} from "@superset/agent-setup";
import { settings } from "@superset/local-db";
import { HOST_HOME_DIR, SUPERSET_HOME_DIR } from "../app-environment";
import { requestAppleEventsAccess } from "../apple-events-permission";
import { localDb } from "../local-db";
import { requestLocalNetworkAccess } from "../local-network-permission";
import { IS_TEST_COPY } from "../named-install/this-install";
import { registerWithMacOSNotificationCenter } from "../notification-center-registration";
import { syncInstalledPluginMcpServers } from "../plugin-installs";
import type { SetupStep } from "./run-steps-once";

function setupAgentIntegrationsFromSettings() {
	const settingsRow = localDb.select().from(settings).get();
	const disabledAgentIds = settingsRow?.disabledAgentHooks ?? [];
	const disabledSkillIds = settingsRow?.disabledSkills ?? [];
	// CLI-launched host-services read these mirrors, not the desktop's settings.
	writeSharedDisabledAgentIds(disabledAgentIds);
	writeSharedDisabledSkillIds(disabledSkillIds);
	setupAgentIntegrations({ disabledAgentIds, disabledSkillIds });
}

/** Fleet: the shared host starts its terminals in its own home, so they run the hook there. */
function updateHostNotifyScript() {
	if (HOST_HOME_DIR === SUPERSET_HOME_DIR || IS_TEST_COPY) return;
	updateNotifyScriptIn(HOST_HOME_DIR);
}

export const POST_ONBOARDING_STEPS: readonly SetupStep[] = [
	["notification-center", registerWithMacOSNotificationCenter],
	["apple-events", requestAppleEventsAccess],
	["local-network", requestLocalNetworkAccess],
	["agent-integrations", setupAgentIntegrationsFromSettings],
	["host-notify-script", updateHostNotifyScript],
	[
		"plugin-mcp-servers",
		() => serializePluginChange(async () => syncInstalledPluginMcpServers()),
	],
];
