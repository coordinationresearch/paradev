import { Trans, useLingui } from "@lingui/react/macro";
import { Command, CommandInput } from "@superset/ui/command";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogHeader,
	DialogTitle,
} from "@superset/ui/dialog";
import { ArrowLeftIcon } from "lucide-react";
import {
	createContext,
	useCallback,
	useContext,
	useEffect,
	useMemo,
	useRef,
	useState,
} from "react";
import { resolveHotkeyFromEvent } from "renderer/hotkeys";
import { FleetSwapFooter } from "renderer/routes/_authenticated/_dashboard/fleet/components/FleetSwapFooter";
import {
	backToGrid,
	focusPlaced,
	newInGrid,
	SWAP_PLACEHOLDER,
	useGridSwapStore,
} from "renderer/routes/_authenticated/_dashboard/fleet/utils/gridSwap";
import { useOpenNewWorkspaceInViewedProject } from "renderer/routes/_authenticated/_dashboard/hooks/useOpenNewWorkspaceInViewedProject";
import { useCommandContext } from "../../core/ContextProvider";
import { executeCommand } from "../../core/execute";
import {
	PALETTE_TOGGLE_ATTRIBUTE,
	useFrameStackStore,
} from "../../core/frames";
import type { Command as CommandType } from "../../core/types";
import { CommandListView } from "../CommandListView/CommandListView";
import { CommandPaletteFooter } from "../CommandPaletteFooter";
import { usePickMoves } from "../hooks/useFirstRowStaysPicked";
import { SubPaletteView } from "../SubPaletteView/SubPaletteView";
import { WorkspaceSwitcherView } from "../WorkspaceList/WorkspaceSwitcherView";

const QueryContext = createContext<string>("");
export function useCommandPaletteQuery(): string {
	return useContext(QueryContext);
}

export function CommandPalette() {
	const { t, i18n } = useLingui();
	const open = useFrameStackStore((s) => s.open);
	const root = useFrameStackStore((s) => s.root);
	const setOpen = useFrameStackStore((s) => s.setOpen);
	const frames = useFrameStackStore((s) => s.frames);
	const pushFrame = useFrameStackStore((s) => s.pushFrame);
	const popFrame = useFrameStackStore((s) => s.popFrame);
	const reset = useFrameStackStore((s) => s.reset);
	const openNewWorkspace = useOpenNewWorkspaceInViewedProject();

	const isSwapping = useGridSwapStore((s) => s.isOn);
	const notePress = useGridSwapStore((s) => s.notePress);

	const context = useCommandContext();
	const [query, setQuery] = useState("");
	const [switcherValue, setSwitcherValue] = useState<string | undefined>();
	const [rootValue, setRootValue] = useState("");
	const { noteKey, notePointer, hasMoved } = usePickMoves(query);
	const inputRef = useRef<HTMLInputElement>(null);
	const depth = frames.length;
	const currentFrame = frames[depth - 1] ?? null;
	const isSwitcher = root === "switcher" && depth === 0;
	const cycle = useMemo(
		() => ({
			selectedValue: switcherValue,
			onSelectedValueChange: setSwitcherValue,
			hasMoved,
		}),
		[switcherValue, hasMoved],
	);
	const isRootList = root !== "switcher" && depth === 0;
	const picked = useMemo(
		() => ({
			selectedValue: rootValue,
			onSelectedValueChange: setRootValue,
			hasMoved,
		}),
		[rootValue, hasMoved],
	);

	const handleOpenChange = useCallback(
		(next: boolean) => {
			setOpen(next);
			if (!next) {
				setQuery("");
				setSwitcherValue(undefined);
				setRootValue("");
				reset();
			}
		},
		[setOpen, reset],
	);

	const handleSelect = useCallback(
		(command: CommandType) => {
			if (command.children || command.renderFrame) {
				pushFrame(command);
				setQuery("");
				return;
			}
			void executeCommand(command, context);
			// The Workspaces command reopens the palette on the switcher.
			if (useFrameStackStore.getState().root === "switcher") return;
			handleOpenChange(false);
		},
		[pushFrame, context, handleOpenChange],
	);

	const handleBack = useCallback(() => {
		// The switcher root goes back to the commands root.
		if (depth > 0) popFrame();
		else setOpen(true);
		setQuery("");
		// Going back can unmount the focused element (the back button leaves
		// with the last frame); return focus to the search input so keyboard
		// navigation keeps working.
		inputRef.current?.focus();
	}, [depth, popFrame, setOpen]);

	const handleKeyDown = useCallback(
		(event: React.KeyboardEvent) => {
			if (query) return;
			// Only a frame leaves on Backspace; the switcher keeps the back
			// arrow, so clearing a query never bounces you out of it.
			const leaves =
				(event.key === "Backspace" && depth > 0) ||
				(event.key === "ArrowLeft" && (depth > 0 || isSwitcher));
			if (leaves) {
				event.preventDefault();
				handleBack();
			}
		},
		[query, depth, isSwitcher, handleBack],
	);

	// cmdk's root Enter handler executes the highlighted list row no matter
	// which element is focused, swallowing Enter aimed at buttons inside the
	// palette (back arrow, expand chevrons). Activate the focused button
	// ourselves; cmdk skips its own handling once the event is
	// defaultPrevented.
	const handleRootKeyDown = useCallback(
		(event: React.KeyboardEvent) => {
			noteKey(event);
			notePress(event.metaKey && event.key === "Enter");
			if (
				(isSwitcher || isSwapping) &&
				resolveHotkeyFromEvent(event.nativeEvent) === "NEW_WORKSPACE"
			) {
				event.preventDefault();
				event.stopPropagation();
				handleOpenChange(false);
				if (!newInGrid()) openNewWorkspace();
				return;
			}
			if (event.key !== "Enter") return;
			if (!(event.target instanceof HTMLElement)) return;
			const button = event.target.closest("button");
			if (!button) return;
			event.preventDefault();
			button.click();
		},
		[
			isSwitcher,
			isSwapping,
			noteKey,
			notePress,
			handleOpenChange,
			openNewWorkspace,
		],
	);

	useEffect(() => {
		if (open) return;
		setQuery("");
		setRootValue("");
	}, [open]);

	// Switching roots while open (⌘⇧K over the switcher, or ⌘. over the
	// commands) starts the new root with a clean query and selection.
	const previousRoot = useRef(root);
	useEffect(() => {
		if (previousRoot.current === root) return;
		previousRoot.current = root;
		setQuery("");
		setSwitcherValue(undefined);
		setRootValue("");
	}, [root]);

	// A frame can also be opened from outside (⌘P over an open palette).
	// Reset during render, so the new frame never renders the old query.
	const frameId = currentFrame?.command.id;
	const [seenFrameId, setSeenFrameId] = useState(frameId);
	if (seenFrameId !== frameId) {
		setSeenFrameId(frameId);
		setQuery("");
		setRootValue("");
	}

	const frameTitle = currentFrame ? i18n._(currentFrame.command.title) : null;
	const placeholder = currentFrame?.command.framePlaceholder
		? i18n._(currentFrame.command.framePlaceholder)
		: frameTitle
			? t({
					message: `Search in ${frameTitle}…`,
				})
			: isSwapping
				? SWAP_PLACEHOLDER
				: isSwitcher
					? t({ message: "Switch to…" })
					: t({ message: "Search workspaces, commands, files…" });

	// Radix would focus the first tabbable, which is the back arrow once a
	// frame is open; typing is what the palette is for.
	const focusInput = useCallback((event: Event) => {
		event.preventDefault();
		inputRef.current?.focus();
	}, []);

	const backButton = (
		<button
			type="button"
			onClick={handleBack}
			aria-label={t({ message: "Back" })}
			className="text-muted-foreground hover:text-foreground"
		>
			<ArrowLeftIcon className="size-4 shrink-0" />
		</button>
	);

	return (
		<Dialog
			open={open}
			onOpenChange={(next) => {
				if (!next) backToGrid();
				handleOpenChange(next);
			}}
		>
			<DialogContent
				showCloseButton={false}
				onOpenAutoFocus={focusInput}
				onCloseAutoFocus={(event) => {
					if (focusPlaced()) event.preventDefault();
				}}
				onClickCapture={(event) => notePress(event.metaKey)}
				onInteractOutside={(event) => {
					// The toggle's own click closes the palette; closing here too would reopen it.
					if (
						event.target instanceof Element &&
						event.target.closest(`[${PALETTE_TOGGLE_ATTRIBUTE}]`)
					) {
						event.preventDefault();
					}
				}}
				className="!max-w-[640px] sm:!max-w-[640px] translate-y-0 max-h-[80vh] overflow-hidden rounded-xl p-0"
				style={{ top: "max(16px, calc(50% - 278px))" }}
			>
				<DialogHeader className="sr-only">
					<DialogTitle>
						<Trans>Command Palette</Trans>
					</DialogTitle>
					<DialogDescription>
						<Trans>Run commands and navigate the application.</Trans>
					</DialogDescription>
				</DialogHeader>
				<Command
					onKeyDown={handleRootKeyDown}
					onPointerMove={notePointer}
					shouldFilter={false}
					value={
						isSwitcher
							? (switcherValue ?? "")
							: isRootList
								? rootValue
								: undefined
					}
					onValueChange={
						isSwitcher
							? setSwitcherValue
							: isRootList
								? setRootValue
								: undefined
					}
					className="[&_[cmdk-group-heading]]:text-muted-foreground **:data-[slot=command-input-wrapper]:h-11 [&_[cmdk-group-heading]]:px-2 [&_[cmdk-group-heading]]:font-medium [&_[cmdk-group]]:px-2 [&_[cmdk-group]:not([hidden])_~[cmdk-group]]:pt-0 [&_[cmdk-input-wrapper]_svg]:h-4 [&_[cmdk-input-wrapper]_svg]:w-4 [&_[cmdk-input]]:h-11 [&_[cmdk-item]]:rounded-md [&_[cmdk-item]]:px-2 [&_[cmdk-item]]:py-[7px] [&_[cmdk-list]]:max-h-[min(500px,calc(80vh-3rem))]"
				>
					<CommandInput
						ref={inputRef}
						value={query}
						onValueChange={setQuery}
						placeholder={placeholder}
						onKeyDown={handleKeyDown}
						leading={depth > 0 || isSwitcher ? backButton : undefined}
					/>
					<QueryContext.Provider value={query}>
						{currentFrame ? (
							<SubPaletteView
								parent={currentFrame.command}
								query={query}
								onSelect={handleSelect}
							/>
						) : isSwitcher ? (
							<WorkspaceSwitcherView query={query} cycle={cycle} />
						) : (
							<CommandListView
								query={query}
								onSelect={handleSelect}
								picked={picked}
							/>
						)}
					</QueryContext.Provider>
					{currentFrame || isSwitcher ? null : !isSwapping ? (
						<CommandPaletteFooter />
					) : (
						<FleetSwapFooter />
					)}
				</Command>
			</DialogContent>
		</Dialog>
	);
}
