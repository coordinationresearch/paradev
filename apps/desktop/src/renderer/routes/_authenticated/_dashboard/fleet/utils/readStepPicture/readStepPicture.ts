import { getHostServiceClientByUrl } from "renderer/lib/host-service-client";
import { decodeBase64 } from "renderer/routes/_authenticated/_dashboard/workspace/$workspaceId/state/fileDocumentStore";
import type { ChatPlace } from "../readTerminalChat";
import { withinMs } from "../withinMs";

const READ_MS = 20_000;

/** A picture one of the chat's steps gave its agent. Null once it's gone. */
export async function readStepPicture(
	{ hostUrl, workspaceId, terminalId }: ChatPlace,
	{ file, at, index }: { file: string; at: number; index: number },
): Promise<Blob | null> {
	const { sessionPicture } = getHostServiceClientByUrl(hostUrl).terminalAgents;
	const place = { file, at, index };
	const answer = await withinMs(READ_MS, (signal) =>
		sessionPicture.query({ workspaceId, terminalId, place }, { signal }),
	);
	if (!answer) return null;
	return new Blob([decodeBase64(answer.data) as BlobPart], {
		type: answer.mimeType,
	});
}
