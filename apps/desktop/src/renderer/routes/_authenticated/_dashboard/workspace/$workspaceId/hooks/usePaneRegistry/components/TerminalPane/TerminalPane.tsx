import { useLingui } from "@lingui/react/macro";
import {
	type RendererContext,
	useIsTabVisible,
	usePaneAreaFocused,
	usePaneFocus,
} from "@superset/panes";
import { toast } from "@superset/ui/sonner";
import { cn } from "@superset/ui/utils";
import { workspaceTrpc } from "@superset/workspace-client";
import { terminalQueryColors } from "renderer/lib/terminal/terminal-query-colors";
import type { OpenFile } from "renderer/routes/_authenticated/_dashboard/workspace/$workspaceId/types";
import "@xterm/xterm/css/xterm.css";
import {
	useCallback,
	useEffect,
	useMemo,
	useRef,
	useState,
	useSyncExternalStore,
} from "react";
import { useTerminalAgentBinding } from "renderer/hooks/host-service/useTerminalAgentBindings";
import { useTerminalAppearance } from "renderer/hooks/useTerminalAppearance";
import { useHotkey } from "renderer/hotkeys";
import {
	actionLabel,
	type FolderClickPolicy,
	folderIntentLabel,
	LinkHoverHint,
	tierFor,
	type UrlLinkAction,
	useTerminalFilePolicy,
	useTerminalFolderPolicy,
	useUrlLinkAction,
} from "renderer/lib/clickPolicy";
import {
	type ConnectionState,
	terminalRuntimeRegistry,
} from "renderer/lib/terminal/terminal-runtime-registry";
import { FleetChatView } from "renderer/routes/_authenticated/_dashboard/fleet/components/FleetChatView";
import { useHeldPane } from "renderer/routes/_authenticated/_dashboard/fleet/components/FleetLivePane/heldPane";
import { FleetSuggestionStrip } from "renderer/routes/_authenticated/_dashboard/fleet/components/FleetSuggestionStrip";
import { useAgentTurn } from "renderer/routes/_authenticated/_dashboard/fleet/hooks/useAgentTurn";
import { useChatDrops } from "renderer/routes/_authenticated/_dashboard/fleet/hooks/useChatDrops";
import { useFleetHost } from "renderer/routes/_authenticated/_dashboard/fleet/hooks/useFleetHost";
import { useFleetTerminalWsUrl } from "renderer/routes/_authenticated/_dashboard/fleet/hooks/useFleetTerminalWsUrl";
import { useShowsChat } from "renderer/routes/_authenticated/_dashboard/fleet/hooks/useShowsChat";
import { useStartingAgent } from "renderer/routes/_authenticated/_dashboard/fleet/hooks/useStartingAgent";
import { useTypeAnswer } from "renderer/routes/_authenticated/_dashboard/fleet/hooks/useTypeAnswer";
import {
	askPlace,
	useFleetAsksStore,
} from "renderer/routes/_authenticated/_dashboard/fleet/utils/fleetAsks";
import { notConnectedToast } from "renderer/routes/_authenticated/_dashboard/fleet/utils/notConnectedToast";
import {
	hasChatView,
	shownIn,
	terminalView,
	useIsChatView,
} from "renderer/routes/_authenticated/_dashboard/fleet/utils/terminalView";
import { usePaneHotkeyEnabled } from "renderer/routes/_authenticated/_dashboard/hooks/usePaneHotkeyEnabled";
import { useOpenInExternalEditor } from "renderer/routes/_authenticated/_dashboard/workspace/$workspaceId/hooks/useOpenInExternalEditor";
import { useRevealInFinder } from "renderer/routes/_authenticated/_dashboard/workspace/$workspaceId/hooks/useRevealInFinder";
import { useRightPaneLinkTarget } from "renderer/routes/_authenticated/_dashboard/workspace/$workspaceId/providers/RightPaneLinkTargetProvider";
import type {
	PaneViewerData,
	TerminalPaneData,
} from "renderer/routes/_authenticated/_dashboard/workspace/$workspaceId/types";
import { useHostWorkspaces } from "renderer/routes/_authenticated/providers/HostWorkspacesProvider";
import { useLocalHostService } from "renderer/routes/_authenticated/providers/LocalHostServiceProvider";
import { ScrollToBottomButton } from "renderer/screens/main/components/WorkspaceView/ContentView/TabsContent/Terminal/ScrollToBottomButton";
import { TerminalSearch } from "renderer/screens/main/components/WorkspaceView/ContentView/TabsContent/Terminal/TerminalSearch";
import { useTheme } from "renderer/stores/theme";
import { resolveTerminalThemeType } from "renderer/stores/theme/utils";
import { isWithinWorkspacePath } from "shared/absolute-paths";
import { useLinkClickHint } from "../../hooks/useLinkClickHint";
import { useSendAttachments } from "../../hooks/useSendAttachments";
import { useWorkspacePathHost } from "../../hooks/useWorkspacePathHost";
import {
	runFileLinkAction,
	runFolderLinkAction,
	runUrlLinkAction,
	type TerminalLinkActionDeps,
	terminalUrlLinkAction,
} from "../../utils/runTerminalLinkAction";
import { AttachmentLimitError } from "../../utils/sendAttachmentsToWorkspace";
import { LinkActionMenu } from "./components/LinkActionMenu";
import { TerminalAgentAutoResume } from "./components/TerminalAgentAutoResume";
import { TerminalCopiedIndicator } from "./components/TerminalCopiedIndicator";
import { TerminalNarrowedBanner } from "./components/TerminalNarrowedBanner";
import {
	TerminalRichInput,
	useIsDraftEmpty,
} from "./components/TerminalRichInput";
import { TerminalSessionEndedFooter } from "./components/TerminalSessionEndedFooter";
import { terminalContextMenuLinkStore } from "./contextMenuLinkStore";
import { useCopyOnSelect } from "./hooks/useCopyOnSelect";
import { useLinkActionMenu } from "./hooks/useLinkActionMenu";
import { type HoveredLink, useLinkHoverState } from "./hooks/useLinkHoverState";
import { useTerminalInterruptClear } from "./hooks/useTerminalInterruptClear";
import { useTerminalSessionEnd } from "./hooks/useTerminalSessionEnd";
import {
	terminalRichInputOpenStore,
	useTerminalRichInputOpen,
} from "./richInputOpenStore";
import { shellEscapePaths } from "./utils";

interface TerminalPaneProps {
	ctx: RendererContext<PaneViewerData>;
	workspaceId: string;
	onOpenFile: OpenFile;
	onRevealPath: (path: string, options?: { isDirectory?: boolean }) => void;
	onNewShell: () => Promise<void>;
}

export function TerminalPane({
	ctx,
	workspaceId,
	onOpenFile,
	onRevealPath,
	onNewShell,
}: TerminalPaneProps) {
	const { t } = useLingui();
	const filePolicy = useTerminalFilePolicy();
	const getUrlAction = useUrlLinkAction("4-tier");
	const folderPolicy = useTerminalFolderPolicy();
	const {
		hoveredLink,
		liveHoveredLinkRef,
		onHover: onLinkHover,
		onLeave: onLinkLeave,
	} = useLinkHoverState();
	const { hint, showHint } = useLinkClickHint();
	const { menu: linkMenu, showLinkMenu, closeLinkMenu } = useLinkActionMenu();
	const openInExternalEditor = useOpenInExternalEditor(workspaceId);
	const revealInFinder = useRevealInFinder(workspaceId);
	// The "reveal" intent falls back to Finder for folders outside the
	// worktree (revealPath's containment check); the hover label needs the
	// same knowledge so it doesn't promise a sidebar reveal it can't do.
	const workspaceQuery = workspaceTrpc.workspace.get.useQuery({
		id: workspaceId,
	});
	const worktreePath = workspaceQuery.data?.worktreePath ?? undefined;
	const paneData = ctx.pane.data as TerminalPaneData;
	const { terminalId } = paneData;
	const terminalInstanceId = ctx.pane.id;
	const containerRef = useRef<HTMLDivElement | null>(null);
	const held = useHeldPane();
	const heldRef = useRef(held);
	heldRef.current = held;
	// Link actions are fired from event handlers (xterm clicks, context-menu
	// selections) that outlive the render they were registered in, so the deps
	// are read through a ref.
	const rightPane = useRightPaneLinkTarget();
	const linkActionDepsRef = useRef<TerminalLinkActionDeps>({
		store: ctx.store,
		onOpenFile,
		onRevealPath,
		openInExternalEditor,
		revealInFinder,
		worktreePath,
		rightPane,
	});
	linkActionDepsRef.current = {
		store: ctx.store,
		onOpenFile,
		onRevealPath,
		openInExternalEditor,
		revealInFinder,
		worktreePath,
		rightPane,
	};
	const [isSearchOpen, setIsSearchOpen] = useState(false);
	// Open/closed is tracked per terminalId in a shared store so the header
	// button and the ⌘I hotkey toggle the same overlay, and the state survives
	// the mounted pane being re-pointed across terminals (tab switch, session
	// dropdown).
	const isRichInputOpen = useTerminalRichInputOpen();
	// Fleet: the agent's session as a chat, over the terminal.
	const reported = useTerminalAgentBinding(workspaceId, terminalId);
	const shown = shownIn(terminalInstanceId, terminalId);
	const wantsChat = useIsChatView(shown);
	const sessionEnd = useTerminalSessionEnd(terminalId, terminalInstanceId);
	const { agent: starting, launchPrompt: startedWith } = useStartingAgent({
		workspaceId,
		terminalId,
		isUnreported: !reported && !sessionEnd.ended,
		// The terminal would take the keys the user is typing.
		staysLate: !useIsDraftEmpty(terminalId),
	});
	const agent = reported ?? starting ?? undefined;
	const chatAgent = hasChatView(agent) ? agent : null;
	const isChat = useShowsChat({
		isChosen: wantsChat,
		workspaceId,
		terminalId,
		agent: chatAgent,
	});
	const chatFocusRef = useRef<(() => void) | null>(null);
	const [chatField, setChatField] = useState<HTMLElement | null>(null);
	const [cardSlot, setCardSlot] = useState<HTMLElement | null>(null);
	const [pillSlot, setPillSlot] = useState<HTMLElement | null>(null);
	const [draftSlot, setDraftSlot] = useState<HTMLElement | null>(null);
	const isHere = useIsTabVisible() && ctx.isActive;
	const isAreaFocused = usePaneAreaFocused();
	useEffect(() => {
		if (!isHere) return;
		return () => terminalView.leave(shown);
	}, [isHere, shown]);

	const appearance = useTerminalAppearance({ clearsOnGlass: true });
	const appearanceRef = useRef(appearance);
	appearanceRef.current = appearance;

	// themeType reaches the host-side respawn fallback so a restored shell
	// gets the right COLORFGBG; PTY env is set at spawn time only.
	const activeTheme = useTheme();
	const themeType = resolveTerminalThemeType({
		activeThemeType: activeTheme?.type,
	});
	const baseWebsocketUrl = useFleetTerminalWsUrl(terminalId);
	const themedUrl = new URL(baseWebsocketUrl);
	themedUrl.searchParams.set("workspaceId", workspaceId);
	themedUrl.searchParams.set("themeType", themeType);
	themedUrl.searchParams.set(
		"colors",
		JSON.stringify(terminalQueryColors(appearance.theme)),
	);
	if (paneData.createOnAttach) {
		themedUrl.searchParams.set("create", "1");
	}
	const websocketUrl = themedUrl.toString();
	const websocketUrlRef = useRef(websocketUrl);
	websocketUrlRef.current = websocketUrl;
	const workspaceIdRef = useRef(workspaceId);
	workspaceIdRef.current = workspaceId;

	const workspaceTrpcUtils = workspaceTrpc.useUtils();
	const invalidateTerminalSessionsRef = useRef(
		workspaceTrpcUtils.terminal.list.invalidate,
	);
	invalidateTerminalSessionsRef.current =
		workspaceTrpcUtils.terminal.list.invalidate;

	// useCallback so useSyncExternalStore doesn't re-subscribe every render —
	// otherwise every keystroke-triggered re-render unsubscribes and
	// re-subscribes the registry listener. See React's useSyncExternalStore
	// docs ("If you don't memoize the subscribe function…").
	const subscribe = useCallback(
		(callback: () => void) =>
			terminalRuntimeRegistry.onStateChange(
				terminalId,
				callback,
				terminalInstanceId,
			),
		[terminalId, terminalInstanceId],
	);
	const getSnapshot = useCallback(
		(): ConnectionState =>
			terminalRuntimeRegistry.getConnectionState(
				terminalId,
				terminalInstanceId,
			),
		[terminalId, terminalInstanceId],
	);
	const connectionState = useSyncExternalStore(subscribe, getSnapshot);

	// Fleet: while another window holds the size, this one's output waits. Dim it
	// so a frozen screen doesn't look live.
	const subscribePaused = useCallback(
		(callback: () => void) =>
			terminalRuntimeRegistry.onNarrowedChange(
				terminalId,
				callback,
				terminalInstanceId,
			),
		[terminalId, terminalInstanceId],
	);
	const getPaused = useCallback(
		() =>
			terminalRuntimeRegistry.isPausedByOtherClient(
				terminalId,
				terminalInstanceId,
			),
		[terminalId, terminalInstanceId],
	);
	const isPaused = useSyncExternalStore(subscribePaused, getPaused);
	const closePaneRef = useRef(ctx.actions.close);
	closePaneRef.current = ctx.actions.close;
	useEffect(() => {
		if (sessionEnd.endedCleanly) closePaneRef.current();
	}, [sessionEnd.endedCleanly]);
	useEffect(() => {
		if (sessionEnd.ended && !sessionEnd.endedCleanly) {
			terminalRuntimeRegistry.persistEndedSession(
				terminalId,
				terminalInstanceId,
			);
		}
	}, [
		sessionEnd.ended,
		sessionEnd.endedCleanly,
		terminalId,
		terminalInstanceId,
	]);

	// DOM-first lifecycle (VSCode/Tabby pattern):
	//   1. mount() attaches xterm to the container synchronously — terminal
	//      is visible immediately, even on cold start. For a warm return
	//      (workspace switch) this reparents the wrapper from the parking
	//      container back into the live tree, preserving the buffer.
	//   2. connect() attaches the WebSocket to that terminalId. The socket is
	//      transport only; it does not carry creation-time intent.
	// The pane never calls createSession over HTTP. Optimistically-inserted
	// panes (`createOnAttach`) let the WS attach create the session; other
	// panes' sessions were created by useTerminalLauncher before the pane
	// landed in the store.
	// Deps narrowed to the terminal identity so provider key remount churn
	// (workspaceId/client briefly flipping while pane data catches up) doesn't
	// re-run this effect. Mutable inputs are read through refs.
	useEffect(() => {
		const container = containerRef.current;
		if (!container) return;

		terminalRuntimeRegistry.mount(
			terminalId,
			container,
			appearanceRef.current,
			terminalInstanceId,
			{ held: heldRef.current },
		);

		return () => {
			terminalRuntimeRegistry.detach(terminalId, terminalInstanceId);
		};
	}, [terminalId, terminalInstanceId]);

	useEffect(() => {
		if (held) return;
		terminalRuntimeRegistry.connect(
			terminalId,
			websocketUrlRef.current,
			terminalInstanceId,
		);
	}, [held, terminalId, terminalInstanceId]);

	// Fleet: a suggested answer open for editing takes the pane's keys.
	const suggestionFieldRef = useRef<HTMLTextAreaElement | null>(null);

	usePaneFocus(() => {
		if (isChat) return chatFocusRef.current?.();
		if (isRichInputOpen) return;
		if (suggestionFieldRef.current) return suggestionFieldRef.current.focus();
		terminalRuntimeRegistry
			.getTerminal(terminalId, terminalInstanceId)
			?.focus();
	});

	useEffect(() => {
		if (!ctx.isActive || isChat) return;
		// Don't pull focus back to xterm while the rich-input overlay owns it.
		if (isRichInputOpen) return;
		if (suggestionFieldRef.current) return suggestionFieldRef.current.focus();

		terminalRuntimeRegistry
			.getTerminal(terminalId, terminalInstanceId)
			?.focus();
	}, [ctx.isActive, terminalId, terminalInstanceId, isRichInputOpen, isChat]);

	const lastInvalidatedOpenSessionRef = useRef<string | null>(null);
	useEffect(() => {
		const invalidateSessionsAfterSocketOpen = () => {
			if (
				terminalRuntimeRegistry.getConnectionState(
					terminalId,
					terminalInstanceId,
				) !== "open"
			) {
				lastInvalidatedOpenSessionRef.current = null;
				return;
			}

			const sessionWorkspaceId = workspaceIdRef.current;
			const invalidateKey = `${sessionWorkspaceId}:${terminalId}:${terminalInstanceId}:${websocketUrlRef.current}`;
			if (lastInvalidatedOpenSessionRef.current === invalidateKey) return;
			lastInvalidatedOpenSessionRef.current = invalidateKey;

			void invalidateTerminalSessionsRef.current({
				workspaceId: sessionWorkspaceId,
			});
		};

		invalidateSessionsAfterSocketOpen();
		return terminalRuntimeRegistry.onStateChange(
			terminalId,
			invalidateSessionsAfterSocketOpen,
			terminalInstanceId,
		);
	}, [terminalId, terminalInstanceId]);

	// WS URL can change while the terminal stays mounted (token refresh, host
	// URL re-resolution on provider remount). Reconnect only if the transport
	// is already live — on initial mount the transport is "disconnected" and
	// we let the mount path above open it.
	// Reconnect on base-URL change only; themeType lives on the ref so a
	// theme toggle doesn't tear down a live shell for a visual-only change.
	// biome-ignore lint/correctness/useExhaustiveDependencies: see comment above
	useEffect(() => {
		terminalRuntimeRegistry.reconnect(
			terminalId,
			websocketUrlRef.current,
			terminalInstanceId,
		);
	}, [terminalId, terminalInstanceId, baseWebsocketUrl]);

	useEffect(() => {
		terminalRuntimeRegistry.updateAppearance(
			terminalId,
			appearance,
			terminalInstanceId,
		);
	}, [terminalId, terminalInstanceId, appearance]);

	const pathHost = useWorkspacePathHost(workspaceId);

	useEffect(() => {
		terminalRuntimeRegistry.setLinkHandlers(
			terminalId,
			{
				stat: (path) => pathHost.stat(path).catch(() => null),
				resolveFile: (reference) =>
					pathHost.resolveFile(reference).catch(() => null),
				onFileLinkClick: (event, link) => {
					if (link.isDirectory) {
						const intent = folderPolicy.getIntent(event);
						if (intent === null) {
							showHint(event.clientX, event.clientY);
							return;
						}
						event.preventDefault();
						runFolderLinkAction(
							linkActionDepsRef.current,
							link.resolvedPath,
							intent,
						);
						return;
					}

					const action = filePolicy.getAction(event);
					if (action === null) {
						showHint(event.clientX, event.clientY);
						return;
					}
					event.preventDefault();
					runFileLinkAction(
						linkActionDepsRef.current,
						{ path: link.resolvedPath, row: link.row, col: link.col },
						action,
					);
				},
				onUrlClick: (event, url) => {
					const action = terminalUrlLinkAction(event, url, getUrlAction);
					if (action === null) {
						if (tierFor(event, "4-tier") === "plain") {
							event.preventDefault();
							showLinkMenu(url, event.clientX, event.clientY);
						} else {
							showHint(event.clientX, event.clientY);
						}
						return;
					}
					event.preventDefault();
					runUrlLinkAction(linkActionDepsRef.current, url, action);
				},
				onLinkHover,
				onLinkLeave,
			},
			terminalInstanceId,
		);
	}, [
		terminalId,
		terminalInstanceId,
		pathHost,
		onLinkHover,
		onLinkLeave,
		showHint,
		showLinkMenu,
		filePolicy,
		getUrlAction,
		folderPolicy,
	]);

	// Publish what a right-click landed on so the pane context menu (built in
	// usePaneRegistry, outside this component) can offer "Open in". Capture
	// phase runs before Radix opens the menu, while the pointer is still over
	// the link, and a right-click on blank terminal records null.
	useEffect(() => {
		const container = containerRef.current;
		if (!container) return;
		const onContextMenu = () => {
			terminalContextMenuLinkStore.record(terminalInstanceId, {
				link: liveHoveredLinkRef.current?.info ?? null,
				deps: linkActionDepsRef.current,
			});
		};
		container.addEventListener("contextmenu", onContextMenu, true);
		return () => {
			container.removeEventListener("contextmenu", onContextMenu, true);
			terminalContextMenuLinkStore.clear(terminalInstanceId);
		};
	}, [terminalInstanceId, liveHoveredLinkRef]);

	// --- Remote image paste ---
	// The default paste path forwards Ctrl+V and lets the TUI read the OS
	// clipboard — which only exists on the machine the PTY runs on. When the
	// workspace lives on another host (relay-reached machine, cloud sandbox),
	// send the clipboard files to the workspace and paste the resulting paths
	// instead. Local workspaces keep the Ctrl+V forward, which lets TUIs
	// attach the image natively.
	const { machineId } = useLocalHostService();
	const hostWorkspaces = useHostWorkspaces();
	const workspaceHostId = hostWorkspaces.workspaces.find(
		(w) => w.id === workspaceId,
	)?.hostId;
	// A cloud sandbox workspace has no host row, so "known list is ready and
	// the workspace isn't in it" also means remote. Until the list is ready
	// the override stays unset and paste falls back to the local behavior.
	const isRemoteHost =
		hostWorkspaces.isReady &&
		Boolean(machineId) &&
		workspaceHostId !== machineId;

	const fleetHost = useFleetHost(workspaceHostId ?? "");

	const sendAttachments = useSendAttachments(workspaceId);

	// Fire-and-forget: ship files to the workspace, then paste the paths.
	const uploadAndPasteFiles = useCallback(
		(files: File[]) => {
			// Fleet: they are in the user's message from now on, so no Return sends a suggested answer.
			const place =
				workspaceHostId && askPlace(workspaceHostId, workspaceId, terminalId);
			const { attaching, typed } = useFleetAsksStore.getState();
			const endAttaching = place ? attaching(place) : undefined;
			void (async () => {
				try {
					const paths = await sendAttachments(files);
					terminalRuntimeRegistry.paste(
						terminalId,
						shellEscapePaths(paths),
						terminalInstanceId,
					);
					if (place) typed(place, "\x16");
				} catch (error) {
					console.error("[v2 Terminal] remote file upload failed", error);
					toast.error(
						error instanceof AttachmentLimitError
							? error.message
							: files.length === 1
								? t({
										message: "Failed to send the file to the remote workspace",
									})
								: t({
										message: "Failed to send the files to the remote workspace",
									}),
					);
				} finally {
					endAttaching?.();
				}
			})();
		},
		[
			terminalId,
			terminalInstanceId,
			sendAttachments,
			t,
			workspaceHostId,
			workspaceId,
		],
	);

	useEffect(() => {
		if (!isRemoteHost || held) return;

		terminalRuntimeRegistry.setImagePasteOverride(
			terminalId,
			uploadAndPasteFiles,
			terminalInstanceId,
		);
		return () => {
			terminalRuntimeRegistry.setImagePasteOverride(
				terminalId,
				null,
				terminalInstanceId,
			);
		};
	}, [terminalId, terminalInstanceId, isRemoteHost, held, uploadAndPasteFiles]);

	useTerminalInterruptClear({
		terminalId,
		terminalInstanceId,
		workspaceId,
		connectionState,
	});

	useCopyOnSelect({ terminalId, terminalInstanceId, connectionState });

	useHotkey(
		"CLEAR_TERMINAL",
		() => {
			terminalRuntimeRegistry.clear(terminalId, terminalInstanceId);
		},
		{ enabled: ctx.isActive && !isChat },
	);

	useHotkey(
		"SCROLL_TO_BOTTOM",
		() => {
			terminalRuntimeRegistry.scrollToBottom(terminalId, terminalInstanceId);
		},
		{ enabled: ctx.isActive },
	);

	const findEnabled = usePaneHotkeyEnabled(ctx.isActive);
	useHotkey("FIND_IN_TERMINAL", () => setIsSearchOpen((prev) => !prev), {
		enabled: findEnabled && !isChat,
		preventDefault: true,
	});

	useHotkey("TOGGLE_TERMINAL_CHAT", () => terminalView.choose(!wantsChat), {
		enabled: ctx.isActive && chatAgent !== null,
		preventDefault: true,
	});

	useHotkey(
		"TOGGLE_TERMINAL_RICH_INPUT",
		() => {
			if (isChat) chatFocusRef.current?.();
			else terminalRichInputOpenStore.toggle("hotkey");
		},
		{ enabled: ctx.isActive, preventDefault: true },
	);

	const closeRichInput = useCallback(() => {
		terminalRichInputOpenStore.close("escape");
		terminalRuntimeRegistry
			.getTerminal(terminalId, terminalInstanceId)
			?.focus();
	}, [terminalId, terminalInstanceId]);

	// Fleet: a saved copy has a terminal before anything connects.
	const showsCopy = useSyncExternalStore(
		useCallback(
			(listener: () => void) =>
				terminalRuntimeRegistry.onSavedCopyChange(
					terminalId,
					listener,
					terminalInstanceId,
				),
			[terminalId, terminalInstanceId],
		),
		() =>
			terminalRuntimeRegistry.getSavedCopy(terminalId, terminalInstanceId) !==
			null,
	);

	// connectionState in deps ensures terminal ref re-derives after connect/disconnect
	// biome-ignore lint/correctness/useExhaustiveDependencies: connectionState and showsCopy are intentionally included to trigger re-derive
	const terminal = useMemo(
		() => terminalRuntimeRegistry.getTerminal(terminalId, terminalInstanceId),
		[terminalId, terminalInstanceId, connectionState, showsCopy],
	);
	useAgentTurn({ hostId: workspaceHostId ?? null, workspaceId, terminalId });
	const typeAnswer = useTypeAnswer({
		workspaceId,
		terminalId,
		terminalInstanceId,
	});

	// biome-ignore lint/correctness/useExhaustiveDependencies: connectionState is intentionally included to trigger re-derive
	const searchAddon = useMemo(
		() =>
			terminalRuntimeRegistry.getSearchAddon(terminalId, terminalInstanceId),
		[terminalId, terminalInstanceId, connectionState, showsCopy],
	);

	const { isDropping, chatDrops } = useChatDrops();
	const [isDropActive, setIsDropActive] = useState(false);
	const dragCounterRef = useRef(0);
	// Fleet: the chat takes the rest of a drag that began over the terminal.
	useEffect(() => {
		if (!isChat) return;
		dragCounterRef.current = 0;
		setIsDropActive(false);
	}, [isChat]);

	const resolveDroppedText = (dataTransfer: DataTransfer): string | null => {
		const files = Array.from(dataTransfer.files);
		if (files.length > 0) {
			const paths = files
				.map((file) => window.webUtils.getPathForFile(file))
				.filter(Boolean);
			return paths.length > 0 ? shellEscapePaths(paths) : null;
		}
		const plainText = dataTransfer.getData("text/plain");
		return plainText ? shellEscapePaths([plainText]) : null;
	};

	const handleDragEnter = (event: React.DragEvent) => {
		event.preventDefault();
		dragCounterRef.current += 1;
		setIsDropActive(true);
	};

	const handleDragOver = (event: React.DragEvent) => {
		event.preventDefault();
		event.dataTransfer.dropEffect = "copy";
	};

	const handleDragLeave = (event: React.DragEvent) => {
		event.preventDefault();
		dragCounterRef.current -= 1;
		if (dragCounterRef.current <= 0) {
			dragCounterRef.current = 0;
			setIsDropActive(false);
		}
	};

	const handleDrop = (event: React.DragEvent) => {
		event.preventDefault();
		dragCounterRef.current = 0;
		setIsDropActive(false);
		// Fleet: a file can't wait for its Mac, so say that it wasn't added.
		const isLateFile =
			event.dataTransfer.files.length > 0 &&
			(showsCopy || connectionState !== "open");
		if (connectionState === "closed" || held || isLateFile) {
			notConnectedToast(fleetHost?.name);
			return;
		}

		// Dropped OS paths are local paths — meaningless on the machine a
		// remote workspace's PTY runs on. When every dropped entry is a plain
		// file, ship the bytes instead. Folders keep the path flow (their File
		// entries carry no content), which at least preserves today's behavior.
		if (isRemoteHost) {
			const items = Array.from(event.dataTransfer.items);
			const allPlainFiles =
				items.length > 0 &&
				items.every(
					(item) =>
						item.kind === "file" &&
						typeof item.webkitGetAsEntry === "function" &&
						item.webkitGetAsEntry()?.isFile === true,
				);
			const files = Array.from(event.dataTransfer.files);
			if (allPlainFiles && files.length > 0) {
				terminalRuntimeRegistry
					.getTerminal(terminalId, terminalInstanceId)
					?.focus();
				uploadAndPasteFiles(files);
				return;
			}
		}

		const text = resolveDroppedText(event.dataTransfer);
		if (!text) return;
		terminalRuntimeRegistry
			.getTerminal(terminalId, terminalInstanceId)
			?.focus();
		terminalRuntimeRegistry.paste(terminalId, text, terminalInstanceId);
	};

	const isCovered = isChat && Boolean(chatAgent);

	return (
		<div
			role="application"
			className={cn(
				"relative flex h-full w-full flex-col p-2 pt-[calc(0.5rem+var(--pane-top-inset,0px))]",
				isChat ? "chat-over-strip" : "bg-[var(--fleet-solid-ground)]",
			)}
			style={isChat ? undefined : { backgroundColor: appearance.veil }}
			onDragEnter={handleDragEnter}
			onDragOver={handleDragOver}
			onDragLeave={handleDragLeave}
			onDrop={handleDrop}
			{...(isChat && chatDrops)}
		>
			{!isChat && (
				<TerminalNarrowedBanner
					terminalId={terminalId}
					terminalInstanceId={terminalInstanceId}
				/>
			)}
			<div
				className={cn(
					"relative min-h-0 flex-1",
					// Fleet: the chat runs up behind the title bar's pills, and the terminal under it keeps its size.
					// The message box glows a little past the chat's edge.
					isChat
						? "-mt-[calc(0.5rem+var(--pane-top-inset,0px))] overflow-clip pt-[calc(0.5rem+var(--pane-top-inset,0px))] [overflow-clip-margin:8px]"
						: "overflow-hidden",
				)}
			>
				<TerminalSearch
					searchAddon={searchAddon}
					isOpen={isSearchOpen}
					onClose={() => setIsSearchOpen(false)}
				/>
				<div
					ref={containerRef}
					className={cn(
						"h-full w-full transition-opacity duration-100",
						isPaused && "opacity-50",
						// Fleet: the chat over it can be clear.
						isCovered && "invisible",
					)}
					style={{ backgroundColor: appearance.background }}
					inert={isChat}
				/>
				{/* Fleet: these stay above the suggestion strip's line. */}
				<div
					className={cn(
						"absolute inset-x-0 bottom-8 h-0",
						isCovered && "invisible",
					)}
				>
					<ScrollToBottomButton terminal={terminal} />
					<TerminalCopiedIndicator terminalInstanceId={terminalInstanceId} />
				</div>
				{!held && (
					<TerminalAgentAutoResume
						key={terminalId}
						workspaceId={workspaceId}
						terminalId={terminalId}
						connectionState={connectionState}
						ctx={ctx}
					/>
				)}
				{isChat && chatAgent && (
					<FleetChatView
						key={terminalId}
						hostId={workspaceHostId ?? null}
						workspaceId={workspaceId}
						terminalId={terminalId}
						terminalInstanceId={terminalInstanceId}
						agent={chatAgent}
						startedWith={startedWith}
						worktreePath={worktreePath}
						isActive={ctx.isActive}
						isDropping={isDropping}
						focusRef={chatFocusRef}
						onField={setChatField}
						onCardSlot={setCardSlot}
						onPillSlot={setPillSlot}
						onDraftSlot={setDraftSlot}
						onOpenFile={onOpenFile}
					/>
				)}
			</div>
			{/* Fleet: what to open and the agent's recommendation, over the terminal's corner. */}
			{!held && (
				<FleetSuggestionStrip
					key={terminalId}
					hostId={workspaceHostId ?? null}
					workspaceId={workspaceId}
					terminalId={terminalId}
					terminal={terminal}
					surfaceRef={containerRef}
					fieldRef={suggestionFieldRef}
					typeAnswer={typeAnswer}
					isCovered={isChat}
					chatField={chatField}
					cardSlot={cardSlot}
					pillSlot={pillSlot}
					draftSlot={draftSlot}
					isActive={isHere && isAreaFocused}
					chatFocusRef={chatFocusRef}
				/>
			)}
			{!isChat && (
				<TerminalRichInput
					workspaceId={workspaceId}
					terminalId={terminalId}
					terminalInstanceId={terminalInstanceId}
					isOpen={isRichInputOpen}
					onClose={closeRichInput}
				/>
			)}
			{sessionEnd.ended && !sessionEnd.endedCleanly && (
				<TerminalSessionEndedFooter
					key={terminalId}
					terminalId={terminalId}
					terminalInstanceId={terminalInstanceId}
					onNewShell={onNewShell}
					onClose={ctx.actions.close}
				/>
			)}
			<div
				className={cn(
					"pointer-events-none absolute inset-0 bg-primary/10 transition-opacity duration-100",
					isDropActive ? "opacity-75" : "opacity-0",
				)}
			/>
			<LinkHoverHint
				hoverLabel={resolveHoverLabel(
					hoveredLink,
					filePolicy,
					getUrlAction,
					folderPolicy,
					worktreePath,
				)}
				hoverPosition={hoveredLink}
				clickHint={hint}
			/>
			<LinkActionMenu
				menu={linkMenu}
				hasRightPane={rightPane !== null}
				onSelect={(url, action) =>
					runUrlLinkAction(linkActionDepsRef.current, url, action)
				}
				onClose={() => {
					closeLinkMenu();
					terminalRuntimeRegistry
						.getTerminal(terminalId, terminalInstanceId)
						?.focus();
				}}
			/>
		</div>
	);
}

// Compute "what would clicking right now do?" for the live link tooltip.
// Files, URLs, and folders all resolve through their settings-driven
// policies; folders additionally swap "reveal" for the Finder fallback when
// the path sits outside the worktree. Returns null when the matching tier
// is unbound — the tooltip stays hidden in that case.
function resolveHoverLabel(
	hovered: HoveredLink | null,
	filePolicy: ReturnType<typeof useTerminalFilePolicy>,
	getUrlAction: UrlLinkAction,
	folderPolicy: FolderClickPolicy,
	worktreePath: string | undefined,
): string | null {
	if (!hovered) return null;
	const event = {
		metaKey: hovered.modifier,
		ctrlKey: false,
		shiftKey: hovered.shift,
	};
	if (hovered.info.kind === "url") {
		const action = terminalUrlLinkAction(event, hovered.info.url, getUrlAction);
		return action ? actionLabel(action, "url") : null;
	}
	if (hovered.info.isDirectory) {
		const intent = folderPolicy.getIntent(event);
		// A folder outside the worktree can't be revealed in the sidebar —
		// clicking falls back to Finder (revealPath), so say that instead.
		if (
			intent === "reveal" &&
			worktreePath &&
			hovered.info.resolvedPath &&
			!isWithinWorkspacePath(worktreePath, hovered.info.resolvedPath)
		) {
			return folderIntentLabel("finder");
		}
		return folderIntentLabel(intent);
	}
	const action = filePolicy.getAction(event);
	return action ? actionLabel(action, "file") : null;
}
