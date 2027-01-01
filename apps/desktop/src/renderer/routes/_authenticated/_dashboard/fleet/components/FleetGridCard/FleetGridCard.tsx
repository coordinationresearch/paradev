import { cn } from "@superset/ui/utils";
import { useEffect, useEffectEvent } from "react";
import type { HostWorkspaceItem } from "renderer/hooks/host-workspaces/useHostWorkspaces";
import { useFleetProjectName } from "../../hooks/useFleetProjectName";
import { useGridAnswer } from "../../hooks/useGridAnswer";
import { useGridCard } from "../../hooks/useGridCard";
import { MAX_PINS, useGridPinsStore } from "../../utils/gridPins";
import { offlineLabel, useMacAnswering } from "../../utils/macLoads";
import { gridPicks } from "../../utils/pickTerminal";
import type { QueueItem } from "../../utils/queue";
import { shortTag } from "../../utils/rowName";
import { splitFace } from "../../utils/sessionHead";
import { keepsFocus } from "../../utils/swallowHeld";
import { FleetGridMark } from "../FleetGridMark";
import { FleetMarkedFace } from "../FleetMarkedFace";
import { FleetNameWithProject } from "../FleetNameWithProject";
import { FleetRowEnd } from "../FleetRowEnd";
import { FleetRowTime } from "../FleetRowTime";
import { CardQuestions } from "../FleetSessionPreview/components/CardQuestions";
import { FleetStageIcon } from "../FleetStageIcon";
import type { TileHandle } from "../FleetTile";
import { TilePinButton } from "../FleetTile/components/TilePinButton";
import { CardReplyBox } from "./components/CardReplyBox";

const BAR_BUTTON =
	"h-7 shrink-0 rounded-md px-2.5 font-medium outline-none hover:bg-muted focus-visible:ring-1 focus-visible:ring-ring";

/** One of the next sessions: what it asks, and the user's answer without opening it. */
export function FleetGridCard({
	slot,
	item,
	workspace,
	hostName,
	onBringUp,
	onOpen,
	onHandle,
}: {
	slot: number;
	item: QueueItem;
	workspace: HostWorkspaceItem;
	hostName: string;
	/** Puts it in the big spot. */
	onBringUp: (workspaceId: string) => void;
	/** Opens the session full size. */
	onOpen: (
		workspaceId: string,
		terminalId: string | null,
		viewKey: string,
	) => void;
	onHandle: (workspaceId: string, handle: TileHandle) => () => void;
}) {
	const { id } = item;
	const projectName = useFleetProjectName(workspace.projectId);
	const { card, said } = useGridCard(item, workspace);
	const answer = useGridAnswer(item, card, said);
	const isMacAnswering = useMacAnswering(workspace.hostId);

	const answerNow = useEffectEvent(
		// In a reply the user has begun, ⌥Return is a new line.
		() => !answer.draft.trim() && answer.answer(),
	);
	useEffect(
		() =>
			onHandle(id, {
				answer: () => answerNow(),
				open: () => onOpen(id, gridPicks.get(id) ?? null, ""),
			}),
		[onHandle, onOpen, id],
	);

	const pins = useGridPinsStore((state) => state.pins);
	const isPinned = pins[slot]?.workspaceId === id;

	const { head, tone } = shortTag(item.tag);
	const { asks, text, unverified, above } = card;
	const note = !item.reachable
		? offlineLabel(hostName, isMacAnswering)
		: said
			? ""
			: "Nothing read from its Mac yet";
	const { face, rest } = item.priority
		? splitFace(item.title)
		: { face: null, rest: item.title };
	return (
		<section
			data-fleet-workspace={id}
			tabIndex={-1}
			aria-label={item.title}
			className="group/card flex min-h-0 flex-col gap-2 pt-1.5 pb-2.5 outline-none"
		>
			<header className="flex h-6 shrink-0 items-center gap-1 pr-3 pl-2.5 text-[13px]">
				<FleetGridMark slot={slot} item={item} />
				<FleetNameWithProject projectName={projectName} className="flex-1">
					<button
						type="button"
						onClick={() => onBringUp(id)}
						className="flex h-6 min-w-0 max-w-full items-center rounded-md px-1.5 font-medium outline-none hover:bg-accent/50 focus-visible:ring-1 focus-visible:ring-ring"
					>
						{item.priority && (
							<FleetMarkedFace face={face} priority={item.priority} />
						)}
						<span className="truncate">{rest}</span>
					</button>
				</FleetNameWithProject>
				<TilePinButton
					isPinned={isPinned}
					canPin={pins.filter((pin) => pin !== null).length < MAX_PINS}
					onToggle={() => {
						const { pin, unpin } = useGridPinsStore.getState();
						if (isPinned) unpin(slot);
						else pin(slot, { workspaceId: id, view: "" });
					}}
					className={cn(
						!isPinned &&
							"hidden group-focus-within/card:flex group-hover/card:flex",
					)}
				/>
				<FleetRowEnd
					time={<FleetRowTime head={head} tone={tone} />}
					stage={<FleetStageIcon stage={item.stage} className="text-[11px]" />}
				/>
			</header>
			<div className="hide-scrollbar min-h-0 space-y-1.5 overflow-y-auto px-3">
				{asks.length > 0 && <CardQuestions asks={asks} />}
				{text && (
					<p className="break-words text-[13px] leading-[18px]">{text}</p>
				)}
				{unverified && (
					<p className="line-clamp-2 break-words text-muted-foreground text-xs leading-4">
						Not tested: {unverified}
					</p>
				)}
				{answer.isOldDraft && card.canReply && (
					<p className="text-muted-foreground text-xs">
						You wrote this before its newest reply
					</p>
				)}
				{above && (
					<div className="line-clamp-5 [@media(min-height:1000px)]:line-clamp-8 space-y-1 break-words text-muted-foreground text-xs leading-[17px]">
						{above.split("\n").map((line, index) => (
							<p
								// biome-ignore lint/suspicious/noArrayIndexKey: two lines can say the same.
								key={index}
								className={cn(line.startsWith("•") && "pl-2.5 -indent-2.5")}
							>
								{line}
							</p>
						))}
					</div>
				)}
				{note && <p className="text-muted-foreground text-xs">{note}</p>}
			</div>
			<div className="mx-3 flex shrink-0 items-end rounded-md bg-muted/60 text-xs focus-within:ring-1 focus-within:ring-ring">
				{answer.sending ? (
					<p className="flex h-7 min-w-0 items-center px-2 text-muted-foreground">
						<span className="truncate">{answer.sending}</span>
					</p>
				) : (
					<>
						{answer.label && (
							<button
								type="button"
								// The big session keeps the cursor.
								{...keepsFocus}
								onClick={() => answer.answer()}
								className={BAR_BUTTON}
							>
								{answer.label}
							</button>
						)}
						{card.canReply ? (
							<CardReplyBox
								value={answer.draft}
								placeholder="Reply"
								onChange={answer.write}
								onSubmit={answer.submit}
								className="border-0 py-1.5"
							/>
						) : (
							<button
								type="button"
								onClick={() => onBringUp(id)}
								className={BAR_BUTTON}
							>
								Open
							</button>
						)}
					</>
				)}
			</div>
		</section>
	);
}
