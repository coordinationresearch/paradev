// harness/* worker tasks. A handoff reads the source agent's session file,
// which can run to hundreds of megabytes; the read and the JSON.parse of
// every line must stay off the host-service event loop.

import { readSessionSettings } from "../../fleet-session-settings/index.ts";
import {
	readSessionChat,
	readStepPicture,
	type SessionChatRead,
	type SessionChatRequest,
} from "../../fleet-terminal-chat/readSessionChat.ts";
import type {
	StepPictureBytes,
	StepPicturePlace,
} from "../../fleet-terminal-chat/stepPicture/index.ts";
import {
	type BundleManifest,
	teleportProviderFor,
	teleportProviderForAgent,
} from "../../teleport/providers/index.ts";
import {
	type HarnessTranscript,
	locateHarnessSessionFile,
	readHarnessHandoff,
	readHarnessTranscript,
} from "../../terminal-agents/harness-sessions/transcript.ts";
import type {
	HarnessEnv,
	HarnessSessionRef,
} from "../../terminal-agents/harness-sessions/types.ts";
import { defineWorkerTask } from "../define-worker-task.ts";

export const harnessTranscriptTask = defineWorkerTask<
	{ ref: HarnessSessionRef; maxChars: number },
	HarnessTranscript | null
>({
	type: "harness/readTranscript",
	handler: async ({ ref, maxChars }) => readHarnessTranscript(ref, maxChars),
});

export const harnessHandoffTask = defineWorkerTask<
	{ ref: HarnessSessionRef; maxChars: number },
	HarnessTranscript | null
>({
	type: "harness/readHandoff",
	handler: async ({ ref, maxChars }) => readHarnessHandoff(ref, maxChars),
});

export const harnessSessionFileTask = defineWorkerTask<
	{ ref: HarnessSessionRef },
	string | null
>({
	type: "harness/locateSessionFile",
	handler: async ({ ref }) => locateHarnessSessionFile(ref),
});

/** Fleet: a page of the chat view drawn over a terminal's agent. */
export const harnessChatTask = defineWorkerTask<
	{ ref: HarnessSessionRef; request: SessionChatRequest },
	SessionChatRead | null
>({
	type: "harness/readChat",
	handler: async ({ ref, request }) => readSessionChat(ref, request),
});

/** Fleet: a picture one of that chat's steps gave its agent. */
export const harnessPictureTask = defineWorkerTask<
	{ ref: HarnessSessionRef; place: StepPicturePlace },
	StepPictureBytes | null
>({
	type: "harness/readPicture",
	handler: async ({ ref, place }) => readStepPicture(ref, place),
});

/** Fleet: the model, thinking level and context a terminal's agent is on. */
export const harnessSettingsTask = defineWorkerTask<
	{ ref: HarnessSessionRef },
	ReturnType<typeof readSessionSettings>
>({
	type: "harness/readSettings",
	handler: async ({ ref }) => readSessionSettings(ref),
});

/** Puts a moved session's files where its agent looks, paths rewritten. */
export const harnessPlaceSessionTask = defineWorkerTask<
	({ harness: string } | { terminalAgent: string }) & {
		manifest: BundleManifest;
		worktreePath: string;
		env: HarnessEnv;
		stageDir: string;
	},
	void
>({
	type: "harness/placeSession",
	handler: async (input) => {
		const owner =
			"terminalAgent" in input ? input.terminalAgent : input.harness;
		const provider =
			"terminalAgent" in input
				? teleportProviderForAgent(input.terminalAgent)
				: teleportProviderFor(input.harness);
		if (!provider) throw new Error(`No teleport provider for ${owner}`);
		await provider.place({
			manifest: input.manifest,
			worktreePath: input.worktreePath,
			env: input.env,
			stageDir: input.stageDir,
		});
	},
});

export const harnessTasks = [
	harnessHandoffTask,
	harnessTranscriptTask,
	harnessSessionFileTask,
	harnessPlaceSessionTask,
	harnessChatTask,
	harnessPictureTask,
	harnessSettingsTask,
];
