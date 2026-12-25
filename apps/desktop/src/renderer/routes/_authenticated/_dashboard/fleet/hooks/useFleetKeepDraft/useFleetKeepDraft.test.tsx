import { afterAll, afterEach, beforeEach, expect, test } from "bun:test";
import { GlobalRegistrator } from "@happy-dom/global-registrator";

const alreadyRegistered = GlobalRegistrator.isRegistered;
if (!alreadyRegistered) GlobalRegistrator.register();
const { act, cleanup, render } = await import("@testing-library/react");
const { PromptInput } = await import("@superset/chat-ui/PromptInput");
const { useNewWorkspaceDraftStore } = await import(
	"renderer/stores/new-workspace-draft"
);
const { useFleetKeepDraft } = await import("./useFleetKeepDraft");

// Bun's createObjectURL refuses happy-dom's File, and the composer previews images with it.
const { createObjectURL, revokeObjectURL } = URL;
URL.createObjectURL = () => "blob:shot";
URL.revokeObjectURL = () => {};

afterEach(cleanup);
afterAll(async () => {
	Object.assign(URL, { createObjectURL, revokeObjectURL });
	if (!alreadyRegistered) await GlobalRegistrator.unregister();
});

const held = () => {
	const { promptDraft, promptAttachments } =
		useNewWorkspaceDraftStore.getState();
	return { promptDraft, promptAttachments };
};

const typed = {
	promptDraft: [{ type: "text" as const, text: "Fix the popover" }],
	promptAttachments: [
		{
			id: "shot",
			file: new File(["png"], "shot.png", { type: "image/png" }),
		},
	],
};

beforeEach(() => {
	useNewWorkspaceDraftStore.getState().resetDraft();
	useNewWorkspaceDraftStore.getState().updateDraft(typed);
});

/** The overlay: nothing mounts in the composer's place once it closes. */
function Overlay({ open }: { open: boolean }) {
	return open ? <Composer /> : null;
}

function Composer() {
	const resetKey = useNewWorkspaceDraftStore((state) => state.resetKey);
	const updateDraft = useNewWorkspaceDraftStore((state) => state.updateDraft);
	const { promptDraft, promptAttachments } = held();
	return (
		<PromptInput
			key={resetKey}
			draft={{ segments: promptDraft, attachments: promptAttachments }}
			onDraftChange={useFleetKeepDraft(resetKey, updateDraft)}
			onSubmit={() => false}
			mentionProviders={[]}
			commands={[]}
		/>
	);
}

test("a sent prompt and its image are gone from the next New Workspace", async () => {
	const view = render(<Overlay open />);
	await act(async () => {});
	expect(held().promptAttachments).toHaveLength(1);

	await act(async () => {
		useNewWorkspaceDraftStore.getState().resetDraft();
		view.rerender(<Overlay open={false} />);
	});

	expect(held()).toEqual({ promptDraft: [], promptAttachments: [] });
});

test("closing without sending keeps the prompt and its image", async () => {
	const view = render(<Overlay open />);
	await act(async () => {});

	await act(async () => {
		view.rerender(<Overlay open={false} />);
	});

	expect(held().promptAttachments).toHaveLength(1);
	expect(held().promptDraft).toMatchObject([{ text: "Fix the popover" }]);
});
