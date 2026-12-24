import { getHostWorkerPool } from "../../workers/host-worker-pool";
import {
	harnessHandoffTask,
	harnessTranscriptTask,
} from "../../workers/tasks/harness";
import type { HarnessTranscript } from "./transcript";
import type { HarnessSessionRef } from "./types";

/**
 * `readHarnessTranscript` on a host worker. A failure answers null so the
 * handoff falls back to the terminal stream rather than failing the dialog.
 */
export function readHarnessTranscriptOffLoop(
	ref: HarnessSessionRef,
	maxChars: number,
): Promise<HarnessTranscript | null> {
	return runOffLoop(harnessTranscriptTask, ref, maxChars);
}

/** `readHarnessHandoff` on a host worker, on the same terms. */
export function readHarnessHandoffOffLoop(
	ref: HarnessSessionRef,
	maxChars: number,
): Promise<HarnessTranscript | null> {
	return runOffLoop(harnessHandoffTask, ref, maxChars);
}

async function runOffLoop(
	task: typeof harnessTranscriptTask,
	ref: HarnessSessionRef,
	maxChars: number,
): Promise<HarnessTranscript | null> {
	try {
		return await getHostWorkerPool().run(task, {
			ref,
			maxChars,
		});
	} catch (error) {
		console.warn(
			`[harness-sessions] reading ${ref.agentId} session ${ref.sessionId} failed:`,
			error,
		);
		return null;
	}
}
