import type { ComponentProps } from "react";
import { LuCheck } from "react-icons/lu";
import { ConnectionPill } from "../../../workspace/$workspaceId/components/HostConnectionPill/components/ConnectionPill";
import type { RecoveryNotice } from "../../utils/recoveryNotice";

/**
 * A session's connection pill, which also says whether another Mac can
 * continue the session once its own is gone. `recovery` is null until then,
 * and the pill is as it was.
 */
export function FleetRecoverPill({
	recovery,
	onContinue,
	onOpen,
	...pill
}: Omit<ComponentProps<typeof ConnectionPill>, "actions" | "retryLabel"> & {
	recovery: RecoveryNotice | null;
	onContinue: () => void;
	/** Opens the workspace the session continued in. */
	onOpen: (workspaceId: string) => void;
}) {
	if (!recovery) return <ConnectionPill {...pill} />;
	if (recovery.kind === "starting") {
		return (
			<ConnectionPill
				label={recovery.mac ? `Continuing on ${recovery.mac}…` : "Continuing…"}
				detail="This Mac must stay awake until then, but you can leave this session. If its own Mac comes back before the agent starts, it goes on there."
				note="takes about 6 minutes"
				hostName={null}
				downSince={null}
				dialing
				onRetry={null}
			/>
		);
	}
	if (recovery.kind === "live") {
		const { mac, workspaceId } = recovery;
		return (
			<ConnectionPill
				label={`Continued on ${mac ?? "another Mac"}`}
				detail="The session goes on in a new workspace there. This one is the old copy."
				hostName={null}
				downSince={null}
				dialing={false}
				onRetry={workspaceId === null ? null : () => onOpen(workspaceId)}
				retryLabel="Open"
				mark={
					<LuCheck
						aria-hidden="true"
						className="size-4 shrink-0 text-emerald-500"
					/>
				}
			/>
		);
	}
	const { note, detail } = recovery;
	return (
		<ConnectionPill
			{...pill}
			wraps
			note={note ?? pill.note}
			detail={[detail, note && pill.note && `${pill.label} (${pill.note}).`]
				.filter(Boolean)
				.join(" ")}
			actions={
				recovery.kind === "offer" ? (
					<button
						type="button"
						onClick={onContinue}
						className="shrink-0 rounded-full bg-foreground px-2.5 py-0.5 font-medium text-background hover:bg-foreground/85"
					>
						Continue on another Mac
					</button>
				) : null
			}
		/>
	);
}
