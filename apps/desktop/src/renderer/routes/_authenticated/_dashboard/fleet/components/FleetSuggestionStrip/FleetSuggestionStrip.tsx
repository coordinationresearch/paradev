import { toast } from "@superset/ui/sonner";
import type { Terminal } from "@xterm/xterm";
import type { FleetAsk } from "main/lib/fleet-asks";
import { type RefObject, useEffect } from "react";
import { electronTrpc } from "renderer/lib/electron-trpc";
import {
	inputKind,
	onTerminalInput,
} from "renderer/lib/terminal/terminal-typed-keys";
import { askPlace, shownAsk, useFleetAsksStore } from "../../utils/fleetAsks";
import { SuggestionRow } from "./components/SuggestionRow";
import { useTakeKey } from "./hooks/useTakeKey";

/**
 * The agent's recommendation under the terminal that asked, one key from sent.
 * The launcher sends it, after its own check of the screen; nothing here writes
 * to the terminal. The row stays until the launcher answers, since a resize
 * would redraw the screen while it's checked.
 */
export function FleetSuggestionStrip({
	hostId,
	workspaceId,
	terminalId,
	terminal,
	surfaceRef,
}: {
	/** Null until this window knows which Mac the workspace is on. */
	hostId: string | null;
	workspaceId: string;
	terminalId: string;
	terminal: Terminal | null;
	/** The box the terminal is drawn in. */
	surfaceRef: RefObject<HTMLElement | null>;
}) {
	const place = hostId && askPlace(hostId, workspaceId, terminalId);
	const ask = useFleetAsksStore((state) => shownAsk(state, place));
	const isSending = useFleetAsksStore(
		(state) => place !== null && state.sending.has(place),
	);

	const { mutateAsync } = electronTrpc.window.askFleetLaunch.useMutation();
	const send = ({ hostId, workspace, terminal, id, hash }: FleetAsk) =>
		mutateAsync({
			op: "answer",
			action: "take",
			hostId,
			workspace,
			terminal,
			id,
			hash,
		});
	const press = async (pressed: FleetAsk) => {
		const { endSend } = useFleetAsksStore.getState();
		// Without a word back it may have gone through, so it's never offered again.
		const reply = await send(pressed).catch(() => undefined);
		if (reply === null) {
			endSend(pressed, false);
			toast.error("The launcher didn't answer", {
				description: "Nothing was sent.",
			});
		} else if (reply?.op !== "answer" || reply.uncertain) {
			endSend(pressed, true);
			toast.warning("Your answer may have arrived", {
				description: "Check the terminal before you answer again.",
			});
		} else {
			endSend(pressed, reply.sent);
			if (!reply.sent) {
				toast.error("Couldn't send your answer", {
					description: reply.why ?? undefined,
				});
			}
		}
	};

	/** Whether the strip shows, so the key was meant for it. */
	const take = (): boolean => {
		const state = useFleetAsksStore.getState();
		if (!place || !shownAsk(state, place)) return false;
		const pressed = state.startSend(place);
		if (pressed) void press(pressed);
		return true;
	};
	useTakeKey(surfaceRef, take);

	useEffect(() => {
		if (!terminal || !place) return;
		const input = onTerminalInput(terminal, (data, isTyped) => {
			if (inputKind(data, isTyped) !== "keys") return;
			useFleetAsksStore.getState().typed(place, data);
		});
		return () => input.dispose();
	}, [terminal, place]);

	if (!ask) return null;
	return (
		<SuggestionRow
			// A click that began on another question isn't for this one.
			key={`${ask.ask}\n${ask.recommendation}`}
			text={ask.recommendation}
			isSending={isSending}
			onTake={take}
		/>
	);
}
