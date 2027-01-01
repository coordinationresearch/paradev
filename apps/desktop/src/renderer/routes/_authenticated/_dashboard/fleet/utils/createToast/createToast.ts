import { toast } from "@superset/ui/sonner";

type Outcome = { ok: true; workspaceId: string } | { ok: false; error: string };

interface CreateToast {
	workspaceId: string;
	prompt: string;
	completed: Promise<Outcome>;
	/** The user opened the new workspace himself, and its page shows how the create went. */
	isViewing: () => boolean;
	open: (workspaceId: string) => void;
}

/**
 * Reports a create the user didn't follow to its page. A failure stays until the user
 * dismisses it: that page holds the error, the user's prompt and Try again, and
 * nothing else says the create failed.
 */
export async function createToast(
	{ workspaceId, prompt, completed, isViewing, open }: CreateToast,
	show: Pick<typeof toast, "loading" | "success" | "error" | "dismiss"> = toast,
): Promise<void> {
	const id = `fleet-create-${workspaceId}`;
	const line = prompt.trim().split("\n")[0] || undefined;
	const classNames = { description: "truncate" };
	const action = (target: string) => ({
		label: "Open",
		onClick: () => open(target),
	});
	show.loading("Starting workspace…", {
		id,
		description: line,
		classNames,
		action: action(workspaceId),
	});
	const outcome = await completed;
	if (isViewing()) {
		show.dismiss(id);
	} else if (outcome.ok) {
		show.success("Workspace started", {
			id,
			description: line,
			classNames,
			action: action(outcome.workspaceId),
			duration: 4000,
		});
	} else {
		show.error("Couldn't create workspace", {
			id,
			description: outcome.error,
			classNames: { description: "" },
			action: action(workspaceId),
			duration: Number.POSITIVE_INFINITY,
		});
	}
}
