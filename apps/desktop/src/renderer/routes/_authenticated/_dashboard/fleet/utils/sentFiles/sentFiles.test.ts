import { expect, test } from "bun:test";
import { QueryClient } from "@tanstack/react-query";
import { chatImageKey } from "../../../workspace/$workspaceId/hooks/usePaneRegistry/components/ChatSession/components/Transcript/hooks/useChatImageSource";
import { sentFiles } from "./sentFiles";

const URL = `data:image/png;base64,${btoa("picture")}`;

test("a picture shows from the box's copy, before and after it is in the workspace", async () => {
	const client = new QueryClient();
	const files = sentFiles(client, "sent-1", [
		{ type: "file", mediaType: "image/png", filename: "a.png", url: URL },
		{ type: "file", mediaType: "", filename: "notes.txt", url: URL },
	]);
	expect(files.parts.map(({ mimeType }) => mimeType)).toEqual([
		"image/png",
		"",
	]);
	expect(client.getQueryData(["attachment", "host", "sent-1/0"])).toBe(URL);

	await files.arrive(
		"Look .paradev/attachments/a-1.png .paradev/attachments/notes.txt",
		{ workspaceId: "w", worktreePath: "/work" },
	);
	const seeded = client.getQueryData<Blob>(
		chatImageKey(
			{
				workspaceId: "w",
				absolutePath: "/work/.paradev/attachments/a-1.png",
				maxBytes: 5 * 1024 * 1024,
			},
			"image/png",
		),
	);
	expect(await seeded?.text()).toBe("picture");

	files.forget();
	expect(client.getQueryData(["attachment", "host", "sent-1/0"])).toBe(
		undefined,
	);
	client.clear();
});
