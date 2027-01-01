import { afterEach, beforeEach, expect, spyOn, test } from "bun:test";
import {
	PromptInput,
	PromptInputAttachment,
	PromptInputAttachments,
	type PromptInputFile,
	PromptInputProvider,
} from "@superset/ui/ai-elements/prompt-input";
import { cleanup, fireEvent, render, waitFor } from "@testing-library/react";
import { draftOf } from "../../terminalDrafts";
import type { UploadHost } from "../../utils/earlyUploads";
import { useEarlyUploads } from "./useEarlyUploads";

// Bun's URL takes no happy-dom File.
let urls: { mockRestore: () => void }[] = [];
let terminalId = "";
let uploaded: string[] = [];
let removed: string[] = [];
let prompts: string[][] = [];
let refuses = false;

const host: UploadHost = {
	upload: async ({ filename }: PromptInputFile) => {
		uploaded.push(filename ?? "");
		return `${filename}`;
	},
	revisionOf: async () => "1",
	remove: async (path) => removed.push(path),
};

function Form({ isReady }: { isReady: boolean }) {
	const uploads = useEarlyUploads(terminalId, host, isReady);
	return (
		<PromptInput
			data-testid="form"
			onSubmit={({ files }) =>
				uploads.whileSending(files, async () => {
					const paths = await uploads.paths(files, host);
					if (refuses) throw new Error("not sent");
					prompts.push(paths);
				})
			}
		>
			<PromptInputAttachments>
				{(file) => <PromptInputAttachment data={file} />}
			</PromptInputAttachments>
		</PromptInput>
	);
}

function Box({ isReady = true }: { isReady?: boolean }) {
	const { textStore, attachmentsStore } = draftOf(terminalId);
	return (
		<PromptInputProvider
			textStore={textStore}
			attachmentsStore={attachmentsStore}
		>
			<Form isReady={isReady} />
		</PromptInputProvider>
	);
}

type Drawn = ReturnType<typeof render>;
const attach = (box: Drawn, ...names: string[]) =>
	fireEvent.change(box.getByLabelText("Upload files"), {
		target: {
			files: names.map(
				(name) => new File([name], name, { type: "text/plain" }),
			),
		},
	});
const send = (box: Drawn) => fireEvent.submit(box.getByTestId("form"));

beforeEach(() => {
	urls = [
		spyOn(URL, "createObjectURL").mockImplementation(
			() => `blob:${crypto.randomUUID()}`,
		),
		spyOn(URL, "revokeObjectURL").mockImplementation(() => {}),
	];
	terminalId = crypto.randomUUID();
	uploaded = [];
	removed = [];
	prompts = [];
	refuses = false;
});
afterEach(() => {
	cleanup();
	for (const url of urls) url.mockRestore();
});

test("a file uploads when it is attached, once, also in a box that is drawn again", async () => {
	const first = render(<Box />);
	attach(first, "a.txt");
	expect(uploaded).toEqual(["a.txt"]);
	first.rerender(<Box />);
	first.unmount();
	const second = render(<Box />);
	send(second);
	await waitFor(() => expect(prompts).toEqual([["a.txt"]]));
	expect(uploaded).toEqual(["a.txt"]);
	expect(removed).toEqual([]);
});

test("a removed file isn't in the prompt, and its copy goes", async () => {
	const box = render(<Box />);
	attach(box, "a.txt", "b.txt");
	const [first] = box.getAllByLabelText("Remove attachment");
	if (first) fireEvent.click(first);
	await waitFor(() => expect(removed).toEqual(["a.txt"]));
	send(box);
	await waitFor(() => expect(prompts).toEqual([["b.txt"]]));
	expect(uploaded).toEqual(["a.txt", "b.txt"]);
});

test("a message that wasn't sent comes back with its uploads", async () => {
	const box = render(<Box />);
	attach(box, "a.txt");
	refuses = true;
	send(box);
	await waitFor(() => expect(box.queryAllByText("a.txt").length).toBe(0));
	await box.findByText("a.txt");
	refuses = false;
	send(box);
	await waitFor(() => expect(prompts).toEqual([["a.txt"]]));
	expect(uploaded).toEqual(["a.txt"]);
});

test("a file attached before the host is known uploads once it is", () => {
	const box = render(<Box isReady={false} />);
	attach(box, "a.txt");
	expect(uploaded).toEqual([]);
	box.rerender(<Box />);
	expect(uploaded).toEqual(["a.txt"]);
});
