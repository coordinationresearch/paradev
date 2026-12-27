import { useRef, useState } from "react";
import { RenameInput } from "renderer/screens/main/components/WorkspaceSidebar/RenameInput";
import {
	editableName,
	editPrefix,
	renamedTo,
} from "../../../../utils/sessionRename";
import { FleetNameWithProject } from "../../../FleetNameWithProject";
import { FleetRowName } from "../../../FleetRowName";
import { FleetTypeMark } from "../../../FleetTypeMark";

/**
 * The session's name as its sidebar row shows it, and the box a click opens.
 * While the box is open everything around it stays drawn and the box fits its
 * text, so nothing else in the bar moves.
 */
export function FleetSessionNameField({
	workspace,
	projectName,
	onRename,
}: {
	workspace: { id: string; hostId: string; name: string };
	projectName: string | null;
	/** False when the rename couldn't start. */
	onRename: (next: string) => boolean;
}) {
	const { name } = workspace;
	const [draft, setDraft] = useState<string | null>(null);
	// Held until the list has the new name, so the old one doesn't flash.
	const [pending, setPending] = useState<{ from: string; to: string } | null>(
		null,
	);
	if (pending && name !== pending.from) setPending(null);
	const focusedBefore = useRef<Element | null>(null);

	// Enter and Escape give the keyboard back to the terminal; a click
	// elsewhere has already taken it from the box.
	const close = () => {
		const back = focusedBefore.current;
		if (
			document.activeElement instanceof HTMLInputElement &&
			back instanceof HTMLElement
		) {
			requestAnimationFrame(() => back.focus());
		}
		setDraft(null);
	};

	const submit = () => {
		if (draft === null) return;
		close();
		const next = renamedTo(name, draft);
		if (next && onRename(next)) setPending({ from: name, to: next });
	};

	const prefix = draft === null ? "" : editPrefix(name);

	return (
		<FleetNameWithProject
			data-fleet-session-name=""
			projectName={projectName}
			className="min-w-40 max-w-[40%] shrink text-[13px]"
		>
			<FleetTypeMark workspace={workspace} className="ml-2 -mr-0.5" />
			{draft === null ? (
				<button
					type="button"
					aria-label="Rename session"
					onPointerDown={() => {
						focusedBefore.current = document.activeElement;
					}}
					onClick={() => setDraft(editableName(name))}
					className="flex h-6 min-w-0 max-w-full cursor-text items-center rounded-md px-2 font-medium hover:bg-accent/50"
				>
					<FleetRowName
						name={pending?.to ?? name}
						className="ml-0"
						tooltip
						withTime
					/>
				</button>
			) : (
				<div className="flex h-6 min-w-0 max-w-full items-center gap-1 pl-2 font-medium">
					{prefix && <span className="shrink-0">{prefix}</span>}
					<RenameInput
						value={draft}
						onChange={setDraft}
						onSubmit={submit}
						onCancel={close}
						aria-label="Session name"
						className="field-sizing-content h-6 min-w-16 max-w-full rounded-md border border-ring bg-transparent px-1 font-medium outline-none"
					/>
				</div>
			)}
		</FleetNameWithProject>
	);
}
