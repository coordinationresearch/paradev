import { expect, mock, test } from "bun:test";
import { createToast } from "./createToast";

type Options = {
	id: string;
	description?: string;
	duration?: number;
	action: { onClick: () => void };
};

function run(
	outcome: { ok: true; workspaceId: string } | { ok: false; error: string },
	viewing = false,
) {
	const open = mock((_id: string) => {});
	const show = {
		loading: mock((_title: string, _options: Options) => ""),
		success: mock((_title: string, _options: Options) => ""),
		error: mock((_title: string, _options: Options) => ""),
		dismiss: mock((_id: string) => ""),
	};
	const done = createToast(
		{
			workspaceId: "new",
			prompt: "Fix the toast\nwith details",
			completed: Promise.resolve(outcome),
			isViewing: () => viewing,
			open,
		},
		show as unknown as Parameters<typeof createToast>[1],
	);
	return { done, open, show };
}

test("a started workspace opens under the id the host gave it", async () => {
	const { done, open, show } = run({ ok: true, workspaceId: "canonical" });
	await done;
	const options = show.success.mock.calls[0]?.[1];
	expect(options?.description).toBe("Fix the toast");
	options?.action.onClick();
	expect(open).toHaveBeenCalledWith("canonical");
});

test("a failed create stays up and opens the page that can retry it", async () => {
	const { done, open, show } = run({ ok: false, error: "disk full" });
	await done;
	const options = show.error.mock.calls[0]?.[1];
	expect(options?.description).toBe("disk full");
	expect(options?.duration).toBe(Number.POSITIVE_INFINITY);
	options?.action.onClick();
	expect(open).toHaveBeenCalledWith("new");
});

test("says nothing more once the user is looking at the workspace", async () => {
	const { done, show } = run({ ok: true, workspaceId: "new" }, true);
	await done;
	expect(show.dismiss).toHaveBeenCalledWith("fleet-create-new");
	expect(show.success).not.toHaveBeenCalled();
});
