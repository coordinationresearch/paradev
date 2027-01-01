import type { ProgressAddon } from "@xterm/addon-progress";
import type { SearchAddon } from "@xterm/addon-search";
import { DEFAULT_TERMINAL_PARKED_RUNTIME_CAP } from "shared/constants";
import { parseHostUrl } from "../direct-macs/routes";
import type { TerminalAppearance } from "./appearance";
import { runWhenParserIdle } from "./parser-idle-gate";
import { savedCopies } from "./saved-copies-files";
import type { UnsavedTerminal } from "./saved-copies-schedule";
import {
	type CatchUpPhase,
	type CatchUpTiming,
	createCatchUp,
} from "./terminal-catch-up";
import { getTerminalSelectionForCopy } from "./terminal-copy";
import type { ImagePasteOverride } from "./terminal-image-paste-fallback";
import {
	type LinkHoverInfo,
	type TerminalLinkHandlers,
	TerminalLinkManager,
} from "./terminal-link-manager";
import { pasteUserText } from "./terminal-replay-write";
import {
	attachToContainer,
	clearPersistedRuntimeState,
	createRuntime,
	detachFromContainer,
	disposeRuntime,
	setCursorStill,
	type TerminalRuntime,
	tryPersistRuntimeState,
	updateRuntimeAppearance,
} from "./terminal-runtime";
import {
	normalizeParkedRuntimeCap,
	selectRuntimesToEvict,
} from "./terminal-runtime-eviction";
import {
	addTypedKeys,
	asksForSecret,
	inputKind,
	onTerminalInput,
	screenText,
	type TypedKeys,
} from "./terminal-typed-keys";
import {
	background,
	type ConnectionState,
	clearLogs,
	connect,
	createTransport,
	disposeTransport,
	getCurrentAt,
	getPersistableSeqAnchor,
	type HeldKeys,
	handleResume,
	moveToPath,
	reconnect,
	sendColors,
	sendDispose,
	sendInput,
	sendResize,
	setVisible,
	type TerminalLogEntry,
	type TerminalTransport,
} from "./terminal-ws-transport";
import type { TerminalFailureClassification } from "./terminalConnectionDiagnostics";

/** Fleet: keeps a link coming up from redialling every terminal in one frame. */
const MOVES_AT_ONCE = 6;

/** Fleet: a pane showing what its terminal last held, not the live session. */
export interface SavedCopy {
	/** When the contents were last known to be current. */
	savedAt: number;
	phase: Exclude<CatchUpPhase, "caught-up">;
	/** When the live session was first asked for, or stopped answering. */
	downSince: number;
	/** Keys that wait for the live session. */
	typed: TypedKeys | null;
}

/** Fleet: keys the live session didn't get, for the user to send or drop. */
export interface UnsentKeys {
	keys: Pick<TypedKeys, "data" | "secret" | "cut">;
	/** "changed": the screen the user typed at is gone. "in-doubt": the link died. */
	reason: "changed" | "in-doubt";
}

/** A link down for less than this comes back unnoticed. */
const LINK_LOST_MS = 2_000;
const LEAVE_SAVE_MS = 300;
const SAVE_TRIES = 3;

interface RegistryEntry {
	terminalId: string;
	instanceId: string;
	runtime: TerminalRuntime | null;
	initialBuffer?: string;
	transport: TerminalTransport;
	linkManager: TerminalLinkManager | null;
	/** Stored until linkManager is created (mount called after setLinkHandlers). */
	pendingLinkHandlers: TerminalLinkHandlers | null;
	/** Survives runtime eviction/rebuild (the override outlives any one xterm). */
	imagePasteOverride: ImagePasteOverride | null;
	/** Monotonic use counter; bumped on mount/detach, drives parked-LRU eviction. */
	lastUsedAt: number;
	/** Fleet: on screen with no connection, until a reading lists its terminal. */
	held: boolean;
	copy: SavedCopy | null;
	copyListeners: Set<() => void>;
	typed: TypedKeys | null;
	/** What the user types on the copy goes to the message box, so no key waits. */
	keepsNoKeys: boolean;
	unsent: UnsentKeys | null;
	linkLostTimer: ReturnType<typeof setTimeout> | null;
	/** When a live link dropped, while it's still down. */
	downSince: number | null;
	stopWatchingLink: (() => void) | null;
	/** The output count and time of the last saved copy. */
	savedOutput: number;
	/** Fleet: what the last copy said of its agent. A Stop can follow the last output. */
	savedAgent: ReturnType<typeof savedCopies.agentOf>;
	savedAt: number;
	/** False for a view that draws no copy label, so it never shows or saves one. */
	keepsCopy: boolean;
	/** The sign-in its contents belong to. */
	account: number;
}

/** Opened with nothing, so what it holds is no copy until the host's history is in. */
function awaitsHistory({ runtime, transport }: RegistryEntry): boolean {
	return runtime?.initialContent === "none" && !transport._historyIn;
}

class TerminalRuntimeRegistryImpl {
	private entries = new Map<string, RegistryEntry>();
	private entryKeysByTerminalId = new Map<string, Set<string>>();
	private useSeq = 0;
	private pendingEviction: ReturnType<typeof setTimeout> | null = null;
	private persistFailureWarnedTerminalIds = new Set<string>();
	private savedCopies = true;
	private linkLostMs = LINK_LOST_MS;
	private leaveSaveMs = LEAVE_SAVE_MS;
	private catchUpTiming: CatchUpTiming = {};
	/**
	 * Cap on parked (hidden) xterm runtimes. Each live runtime holds its full
	 * scrollback and a WebGL context (~55–70 MB RSS measured), so parked
	 * instances beyond this are released — buffer saved as a copy,
	 * PTY untouched — and rebuilt from that copy on next mount.
	 * User-configurable via settings.setTerminalParkedRuntimeCap. (SUPER-1545)
	 */
	private parkedRuntimeCap = DEFAULT_TERMINAL_PARKED_RUNTIME_CAP;

	setParkedRuntimeCap(cap: number) {
		const normalized = normalizeParkedRuntimeCap(cap);
		if (normalized === null) return;
		this.parkedRuntimeCap = normalized;
		this.scheduleParkedEviction();
	}

	private getEntryKey(terminalId: string, instanceId = terminalId): string {
		return `${terminalId}\u0000${instanceId}`;
	}

	private getOrCreateEntry(
		terminalId: string,
		instanceId = terminalId,
	): RegistryEntry {
		const key = this.getEntryKey(terminalId, instanceId);
		let entry = this.entries.get(key);
		if (entry) return entry;

		entry = {
			terminalId,
			instanceId,
			runtime: null,
			transport: createTransport(),
			linkManager: null,
			pendingLinkHandlers: null,
			imagePasteOverride: null,
			lastUsedAt: 0,
			held: false,
			copy: null,
			copyListeners: new Set(),
			typed: null,
			keepsNoKeys: false,
			unsent: null,
			linkLostTimer: null,
			downSince: null,
			stopWatchingLink: null,
			savedOutput: 0,
			savedAgent: undefined,
			savedAt: 0,
			keepsCopy: true,
			account: savedCopies.account,
		};

		this.entries.set(key, entry);
		let keys = this.entryKeysByTerminalId.get(terminalId);
		if (!keys) {
			keys = new Set();
			this.entryKeysByTerminalId.set(terminalId, keys);
		}
		keys.add(key);
		return entry;
	}

	private getEntry(
		terminalId: string,
		instanceId?: string,
	): RegistryEntry | null {
		if (instanceId) {
			return this.entries.get(this.getEntryKey(terminalId, instanceId)) ?? null;
		}
		return this.getPrimaryEntry(terminalId);
	}

	private getPrimaryEntry(terminalId: string): RegistryEntry | null {
		const defaultEntry = this.entries.get(this.getEntryKey(terminalId));
		if (defaultEntry) return defaultEntry;

		const keys = this.entryKeysByTerminalId.get(terminalId);
		const firstKey = keys?.values().next().value;
		return firstKey ? (this.entries.get(firstKey) ?? null) : null;
	}

	private getEntries(terminalId: string): RegistryEntry[] {
		const keys = this.entryKeysByTerminalId.get(terminalId);
		if (!keys) return [];
		return Array.from(keys)
			.map((key) => this.entries.get(key))
			.filter((entry): entry is RegistryEntry => Boolean(entry));
	}

	private deleteEntry(entry: RegistryEntry) {
		const key = this.getEntryKey(entry.terminalId, entry.instanceId);
		this.entries.delete(key);
		const keys = this.entryKeysByTerminalId.get(entry.terminalId);
		if (!keys) return;
		keys.delete(key);
		if (keys.size === 0) {
			this.entryKeysByTerminalId.delete(entry.terminalId);
		}
	}

	private serializeExistingRuntime(
		terminalId: string,
		excludedInstanceId: string,
	): string | undefined {
		for (const entry of this.getEntries(terminalId)) {
			if (entry.instanceId === excludedInstanceId || !entry.runtime) continue;
			if (entry.held || entry.copy) continue;
			if (awaitsHistory(entry)) continue;
			try {
				return entry.runtime.serializeAddon.serialize({ scrollback: 1000 });
			} catch {
				return undefined;
			}
		}
		return undefined;
	}

	/**
	 * Ensure the xterm runtime exists and attach it to `container`.
	 * Synchronous. DOM-only — the WebSocket transport is untouched.
	 *
	 * Matches VSCode's pattern (`TerminalInstance.attachToElement`) and
	 * Tabby's (`XTermFrontend.attach`): the terminal renders immediately
	 * with a blank cursor, the backend pipe catches up via `connect()` once
	 * the caller has confirmed the server session exists. Decoupling the
	 * DOM from the transport is what lets a terminal survive workspace
	 * switches without an in-flight WebSocket being opened against a
	 * nonexistent session.
	 */
	mount(
		terminalId: string,
		container: HTMLDivElement,
		appearance: TerminalAppearance,
		instanceId = terminalId,
		{
			held = false,
			keepsCopy = true,
		}: { held?: boolean; keepsCopy?: boolean } = {},
	) {
		const entry = this.getOrCreateEntry(terminalId, instanceId);
		entry.lastUsedAt = ++this.useSeq;

		if (!entry.runtime) {
			entry.keepsCopy = keepsCopy;
			entry.account = savedCopies.account;
			const copy = keepsCopy ? savedCopies.peek(terminalId) : null;
			entry.runtime = createRuntime(terminalId, appearance, {
				copy,
				initialBuffer:
					entry.initialBuffer ??
					this.serializeExistingRuntime(terminalId, instanceId),
			});
			entry.initialBuffer = undefined;
			entry.transport._isMeasured = () => entry.runtime?.isMeasured ?? false;
			// Pair the transport's stream position with what the fresh xterm
			// actually contains: the persisted anchor belongs to the persisted
			// snapshot only; sibling-seeded content has no known position.
			if (!entry.transport._hasReceivedBytes) {
				entry.transport._xtermHadContent =
					entry.runtime.initialContent !== "none";
				if (
					entry.transport.seqAnchor === null &&
					entry.runtime.initialContent === "restored"
				) {
					entry.transport.seqAnchor = copy?.anchor ?? null;
				}
			}
			if (entry.runtime.initialContent !== "none") {
				entry.transport._repaintRequest = "needed";
			}
			if (entry.runtime.initialContent === "restored") {
				entry.transport._currentAt = copy?.currentAt ?? null;
				entry.transport._screenProven = copy?.proven ?? false;
			}
			// Keys typed on restored contents wait even when it connects at once.
			if (
				held ||
				(this.savedCopies && entry.runtime.initialContent === "restored")
			) {
				this.hold(entry);
			}
			if (keepsCopy) this.watchLink(entry);
			// Rows only: a workspace switch changes the columns for a moment, and
			// only a row change drops rows from the screen.
			let lastRows = entry.runtime.terminal.rows;
			entry.runtime.terminal.onResize(({ rows }) => {
				if (rows !== lastRows && entry.transport.connectionState !== "open") {
					entry.transport._repaintRequest = "needed";
				}
				lastRows = rows;
			});
			entry.runtime.imagePasteOverride = entry.imagePasteOverride;
			entry.linkManager = new TerminalLinkManager(entry.runtime.terminal);
			if (entry.pendingLinkHandlers) {
				entry.linkManager.setHandlers(entry.pendingLinkHandlers);
				entry.pendingLinkHandlers = null;
			}
		} else {
			updateRuntimeAppearance(entry.runtime, appearance);
		}

		const { runtime, transport } = entry;
		setVisible(transport, true);
		attachToContainer(
			runtime,
			container,
			() => {
				sendResize(transport, runtime.terminal.cols, runtime.terminal.rows);
			},
			{ focus: false },
		);
	}

	/**
	 * Open (or re-use) the WebSocket transport for this terminal.
	 * The server session must already exist; the WebSocket route only attaches
	 * this xterm instance to the terminal id.
	 *
	 * Idempotent: no-op if already connected/connecting to the same URL.
	 */
	connect(terminalId: string, wsUrl: string, instanceId = terminalId) {
		const entry = this.getEntry(terminalId, instanceId);
		if (!entry?.runtime) return;
		if (entry.held) this.endHold(entry);
		connect(entry.transport, entry.runtime.terminal, wsUrl);
	}

	/** Fleet: shows the saved copy and opens no socket until `connect()`. */
	private hold(entry: RegistryEntry) {
		const { runtime, transport } = entry;
		if (!runtime) return;
		entry.held = true;
		transport._onDataDisposable = onTerminalInput(
			runtime.terminal,
			(data, isTyped) => this.keepTyped(entry, data, isTyped),
		);
		this.setCopy(entry, {
			savedAt: transport._currentAt ?? Date.now(),
			phase: "waiting",
			downSince: Date.now(),
			typed: entry.typed,
		});
	}

	private endHold(entry: RegistryEntry) {
		const { runtime, transport } = entry;
		if (!runtime) return;
		entry.held = false;
		// The missed bytes were laid out for the copy's width, so at another
		// width the host must repaint instead.
		if (runtime.terminal.cols !== runtime.initialCols) {
			transport.seqAnchor = null;
		}
		this.followCatchUp(entry);
	}

	/** Until the pane shows the live session, its keys wait and its copy says so. */
	private followCatchUp(entry: RegistryEntry) {
		const { runtime, transport } = entry;
		if (!runtime) return;
		transport._onInputToCopy = (data, isTyped) =>
			this.keepTyped(entry, data, isTyped);
		transport._catchUp = createCatchUp({
			...this.catchUpTiming,
			afterParsed: (callback) => {
				transport._writeCoalescer?.flushSync();
				runtime.terminal.write("", callback);
			},
			onPhase: (phase) => {
				if (phase === "caught-up") {
					transport._catchUp = null;
					this.settleTyped(entry);
					this.setCopy(entry, null);
				} else if (entry.copy) {
					this.setCopy(entry, { ...entry.copy, phase });
				}
			},
		});
	}

	private keepTyped(entry: RegistryEntry, data: string, isTyped: boolean) {
		const kind = inputKind(data, isTyped);
		if (kind === "reply") sendInput(entry.transport, data, { isTyped });
		if (kind !== "keys" || !entry.runtime || !entry.copy) return;
		if (entry.keepsNoKeys) return;
		entry.typed = addTypedKeys(entry.typed, data, entry.runtime.terminal);
		this.setCopy(entry, { ...entry.copy, typed: entry.typed });
	}

	/** Fleet: a message box takes what the user types on the copy, or no longer does. */
	setKeepsNoKeys(terminalId: string, on: boolean, instanceId?: string) {
		const entry = this.getEntry(terminalId, instanceId);
		if (entry) entry.keepsNoKeys = on;
	}

	/** Fleet: hands the keys that wait to the message box, which edits them. */
	takeTypedKeys(terminalId: string, instanceId?: string): TypedKeys | null {
		const entry = this.getEntry(terminalId, instanceId);
		if (!entry?.typed) return null;
		const { typed } = entry;
		entry.typed = null;
		if (entry.copy) this.setCopy(entry, { ...entry.copy, typed: null });
		return typed;
	}

	/** Sends the waiting keys, or asks first when they may answer something else. */
	private settleTyped(entry: RegistryEntry) {
		const { typed, runtime, transport } = entry;
		entry.typed = null;
		if (!typed || !runtime || transport.sessionEnded) return;
		if (
			transport._seqCounting &&
			transport._screenProven &&
			!typed.left &&
			!typed.cut &&
			typed.screen === screenText(runtime.terminal) &&
			sendInput(transport, typed.data, { secret: typed.secret })
		) {
			return;
		}
		this.addUnsent(entry, typed, "changed");
	}

	private addUnsent(
		entry: RegistryEntry,
		keys: UnsentKeys["keys"],
		reason: UnsentKeys["reason"],
	) {
		const before = entry.unsent;
		entry.unsent = {
			keys: before
				? {
						data: before.keys.data + keys.data,
						secret: before.keys.secret || keys.secret,
						cut: before.keys.cut || keys.cut,
					}
				: keys,
			reason: before?.reason ?? reason,
		};
		this.tellCopyListeners(entry);
	}

	/** Shows the pane as a copy once its link has been down for a while. */
	private watchLink(entry: RegistryEntry) {
		const { transport } = entry;
		if (entry.stopWatchingLink) return;
		transport._asksForSecret = () =>
			entry.runtime !== null && asksForSecret(entry.runtime.terminal);
		transport._onInputInDoubt = (input) => {
			if (!this.savedCopies) return;
			this.addUnsent(entry, { ...input, cut: false }, "in-doubt");
		};
		transport._onInputWhileDown = (data, isTyped) => {
			if (inputKind(data, isTyped) !== "keys") return false;
			this.linkLost(entry);
			if (!entry.copy) return false;
			this.keepTyped(entry, data, isTyped);
			return true;
		};
		const onState = () => {
			const { connectionState } = transport;
			const down =
				connectionState === "closed" || connectionState === "connecting";
			if (!down) {
				if (entry.linkLostTimer !== null) clearTimeout(entry.linkLostTimer);
				entry.linkLostTimer = null;
				entry.downSince = null;
				return;
			}
			entry.downSince ??= Date.now();
			if (entry.linkLostTimer !== null || entry.copy) return;
			entry.linkLostTimer = setTimeout(() => {
				entry.linkLostTimer = null;
				this.linkLost(entry);
			}, this.linkLostMs);
		};
		transport.stateListeners.add(onState);
		entry.stopWatchingLink = () => {
			transport.stateListeners.delete(onState);
			if (entry.linkLostTimer !== null) clearTimeout(entry.linkLostTimer);
			entry.linkLostTimer = null;
			entry.stopWatchingLink = null;
		};
	}

	private linkLost(entry: RegistryEntry) {
		const { runtime, transport } = entry;
		if (!runtime || !this.savedCopies || entry.copy) return;
		if (transport._currentAt === null || transport._terminated) return;
		this.setCopy(entry, {
			savedAt: transport._currentAt,
			phase: "waiting",
			downSince: entry.downSince ?? Date.now(),
			typed: null,
		});
		this.followCatchUp(entry);
	}

	/** Fleet: the off switch. Off, a lost link behaves as it did before copies. */
	setSavedCopies(on: boolean) {
		this.savedCopies = on;
		savedCopies.setOn(on);
	}

	/**
	 * Fleet: the user's keys wait while an answer goes in, until the function it gives
	 * back is called. They go in then if the answer did and the link held.
	 * Otherwise they might answer something else, so the user is asked.
	 */
	holdKeys(terminalId: string, instanceId?: string): (goIn: boolean) => void {
		const entry = this.getEntry(terminalId, instanceId);
		if (!entry || entry.transport._heldKeys) return () => {};
		const { transport } = entry;
		const held: HeldKeys = {
			data: [],
			secret: false,
			isSameLink: transport.connectionState === "open" && !transport._catchUp,
		};
		transport._heldKeys = held;
		const onState = () => {
			held.isSameLink = false;
		};
		transport.stateListeners.add(onState);
		return (goIn) => {
			if (transport._heldKeys !== held) return;
			transport._heldKeys = null;
			transport.stateListeners.delete(onState);
			const { data, secret } = held;
			while (goIn && held.isSameLink && data[0] !== undefined) {
				if (!sendInput(transport, data[0], { secret })) break;
				data.shift();
			}
			if (data.length === 0) return;
			const keys = { data: data.join(""), secret, cut: false };
			this.addUnsent(entry, keys, "changed");
		};
	}

	areKeysHeld(terminalId: string, instanceId?: string): boolean {
		return !!this.getEntry(terminalId, instanceId)?.transport._heldKeys;
	}

	getUnsentKeys(terminalId: string, instanceId?: string): UnsentKeys | null {
		return this.getEntry(terminalId, instanceId)?.unsent ?? null;
	}

	/** Sends the keys that waited, or drops them. They stay when the link is down. */
	resolveUnsentKeys(
		terminalId: string,
		choice: "send" | "discard",
		instanceId?: string,
	) {
		const entry = this.getEntry(terminalId, instanceId);
		if (!entry?.unsent) return;
		if (choice === "send") {
			if (entry.copy || entry.transport._heldKeys) return;
			const { data, secret } = entry.unsent.keys;
			if (!sendInput(entry.transport, data, { secret })) return;
		}
		entry.unsent = null;
		this.tellCopyListeners(entry);
		entry.runtime?.terminal.focus();
	}

	/** Leaves the entry as if never mounted, and the stored copy untouched. */
	private dropHeld(entry: RegistryEntry) {
		const { runtime, transport } = entry;
		if (!runtime) return;
		entry.linkManager?.dispose();
		entry.linkManager = null;
		transport._onDataDisposable?.dispose();
		transport._onDataDisposable = null;
		entry.stopWatchingLink?.();
		disposeRuntime(runtime, { persistedState: "preserve" });
		entry.runtime = null;
		entry.held = false;
		transport.seqAnchor = null;
		transport._xtermHadContent = false;
		transport._repaintRequest = "none";
		transport._currentAt = null;
		transport._screenProven = true;
		this.setCopy(entry, null);
	}

	private setCopy(entry: RegistryEntry, copy: SavedCopy | null) {
		if (entry.copy === copy) return;
		entry.copy = copy;
		if (entry.runtime) setCursorStill(entry.runtime, copy !== null);
		this.tellCopyListeners(entry);
	}

	private tellCopyListeners(entry: RegistryEntry) {
		for (const listener of entry.copyListeners) listener();
	}

	/** Fleet: the copy this pane shows, or null once it shows the live session. */
	getSavedCopy(terminalId: string, instanceId?: string): SavedCopy | null {
		return this.getEntry(terminalId, instanceId)?.copy ?? null;
	}

	onSavedCopyChange(
		terminalId: string,
		listener: () => void,
		instanceId = terminalId,
	): () => void {
		const entry = this.getOrCreateEntry(terminalId, instanceId);
		entry.copyListeners.add(listener);
		return () => {
			entry.copyListeners.delete(listener);
		};
	}

	/**
	 * Swap the transport onto a new URL when it's already been brought up
	 * once. Used by effects watching `websocketUrl` — they fire on initial
	 * mount when the transport is still `"disconnected"` and the mount effect
	 * owns the initial connect.
	 *
	 * Skipped states: `"disconnected"` (never opened; caller should use
	 * `connect()` from the mount path). Allowed states: `"connecting"` (connect()
	 * cleanly aborts the in-flight socket), `"open"` (standard swap), and
	 * `"closed"` (previously live and mid-auto-reconnect — swap the URL so the
	 * reconnect targets the new endpoint).
	 */
	reconnect(terminalId: string, wsUrl: string, instanceId = terminalId) {
		const entry = this.getEntry(terminalId, instanceId);
		if (!entry?.runtime) return;
		if (entry.transport.connectionState === "disconnected") return;
		if (entry.transport.currentUrl === wsUrl) return;
		connect(entry.transport, entry.runtime.terminal, wsUrl);
	}

	/**
	 * Manually re-dial after the transport stopped trying (access denied, fatal
	 * server error, PTY exit). reconnect() clears the terminated flag and forces
	 * an immediate dial, restarting a dead loop.
	 */
	retryConnect(terminalId: string, instanceId = terminalId) {
		const entry = this.getEntry(terminalId, instanceId);
		if (!entry?.runtime) return;
		reconnect(entry.transport);
	}

	/** Re-dial this host's dropped terminals now, without waiting out their backoff. */
	resumeHost(hostUrl: string) {
		const hostSocketUrl = `${hostUrl.replace(/^http/, "ws").replace(/\/$/, "")}/`;
		for (const { transport } of this.entries.values()) {
			if (transport.currentUrl?.startsWith(hostSocketUrl)) {
				handleResume(transport);
			}
		}
	}

	/** Fleet: move this host's terminals onto or off its direct link, a few at a time. */
	moveHost(routingKey: string, direct: boolean): boolean {
		let moved = 0;
		let waiting = false;
		for (const { transport } of this.entries.values()) {
			const host = parseHostUrl(transport.currentUrl ?? "");
			if (host?.routingKey !== routingKey) continue;
			// A dead link's terminals are all down already, so they move together.
			if (direct && moved >= MOVES_AT_ONCE) return false;
			const result = moveToPath(transport, direct);
			if (result === "moved") moved++;
			if (result === "waiting") waiting = true;
		}
		return !waiting;
	}

	/**
	 * Set link handler callbacks for a terminal. Safe to call before or after
	 * mount(). If the runtime already exists, link providers are re-registered.
	 */
	setLinkHandlers(
		terminalId: string,
		handlers: TerminalLinkHandlers,
		instanceId = terminalId,
	) {
		const entry = this.getOrCreateEntry(terminalId, instanceId);
		if (entry.linkManager) {
			entry.linkManager.setHandlers(handlers);
		} else {
			entry.pendingLinkHandlers = handlers;
		}
	}

	/**
	 * Set (or clear, with null) the image-paste override for a terminal. Safe
	 * to call before or after mount(); survives runtime eviction/rebuild.
	 */
	setImagePasteOverride(
		terminalId: string,
		override: ImagePasteOverride | null,
		instanceId = terminalId,
	) {
		const entry = this.getOrCreateEntry(terminalId, instanceId);
		entry.imagePasteOverride = override;
		if (entry.runtime) {
			entry.runtime.imagePasteOverride = override;
		}
	}

	/**
	 * Park the wrapper in the hidden body-level container. Runtime and
	 * transport stay alive; DOM is moved off the React-controlled tree so
	 * it survives the parent unmount without re-entering xterm.open().
	 */
	detach(terminalId: string, instanceId = terminalId) {
		const entry = this.getEntry(terminalId, instanceId);
		if (!entry?.runtime) return;
		if (entry.typed) entry.typed = { ...entry.typed, left: true };
		if (entry.held) {
			this.dropHeld(entry);
			return;
		}

		entry.lastUsedAt = ++this.useSeq;
		// A parked pane keeps its socket, but it is no longer showing anything —
		// stop its dims from constraining the clients that are.
		setVisible(entry.transport, false);
		// Land any frame-pending output in xterm, which draws no frames now.
		entry.transport._writeCoalescer?.flushSync();
		detachFromContainer(entry.runtime);
		this.saveAfterLeaving(entry);
		background(entry.transport);
		this.scheduleParkedEviction();
	}

	/**
	 * Deferred so a workspace switch (detach batch, then mount batch in the
	 * next effect pass) re-adopts parked runtimes before eviction counts them.
	 */
	private scheduleParkedEviction() {
		if (this.pendingEviction !== null) return;
		this.pendingEviction = setTimeout(() => {
			this.pendingEviction = null;
			this.evictExcessParkedRuntimes();
		}, 0);
	}

	private evictExcessParkedRuntimes() {
		const parkedEntries = Array.from(this.entries.values()).filter(
			(entry) => entry.runtime?.container === null,
		);

		// A pane can detach before the animation-frame output batch has reached
		// xterm. Flush it, then wait for xterm's parser callback before
		// serializing the buffer.
		for (const entry of parkedEntries) {
			entry.transport._writeCoalescer?.flushSync();
		}
		const parsingEntries = parkedEntries.filter(
			(entry) => (entry.runtime?.gate.pending ?? 0) > 0,
		);
		if (parsingEntries.length > 0) {
			for (const entry of parsingEntries) {
				const gate = entry.runtime?.gate;
				if (gate) {
					runWhenParserIdle(gate, () => this.scheduleParkedEviction());
				}
			}
			return;
		}

		const victims = selectRuntimesToEvict(
			this.entries.values(),
			this.parkedRuntimeCap,
		);
		for (const entry of victims) {
			// Keys the user hasn't sent or dropped live only here.
			if (entry.typed || entry.unsent || entry.transport._heldKeys) continue;
			if (!entry.runtime || !this.saveCopy(entry)) {
				this.warnPersistFailureOnce(entry.terminalId);
				continue;
			}
			this.clearPersistFailureWarning(entry.terminalId);
			// tryPersistRuntimeState already wrote the snapshot. Preserve it while
			// disposing instead of serializing and writing the same buffer twice.
			this.disposeEntry(entry, { persistedState: "preserve" });
		}
	}

	updateAppearance(
		terminalId: string,
		appearance: TerminalAppearance,
		instanceId = terminalId,
	) {
		const entry = this.getEntry(terminalId, instanceId);
		if (!entry?.runtime) return;

		// The refit may defer until the parser drains; the callback reports it.
		const transport = entry.transport;
		sendColors(
			entry.transport,
			appearance.theme,
			entry.runtime.terminal.options.theme !== appearance.theme,
		);
		updateRuntimeAppearance(entry.runtime, appearance, () => {
			const runtime = entry.runtime;
			if (!runtime) return;
			sendResize(transport, runtime.terminal.cols, runtime.terminal.rows);
		});
	}

	/** Apply settings changes to every live runtime, including parked runtimes. */
	updateAllAppearances(appearance: TerminalAppearance) {
		for (const entry of this.entries.values()) {
			if (!entry.runtime) continue;
			sendColors(
				entry.transport,
				appearance.theme,
				entry.runtime.terminal.options.theme !== appearance.theme,
			);
			updateRuntimeAppearance(entry.runtime, appearance, () => {
				const runtime = entry.runtime;
				if (!runtime) return;
				sendResize(
					entry.transport,
					runtime.terminal.cols,
					runtime.terminal.rows,
				);
			});
		}
	}

	private disposeEntry(
		entry: RegistryEntry,
		options: { persistedState?: "clear" | "preserve" } = {},
	) {
		entry.linkManager?.dispose();
		entry.stopWatchingLink?.();
		disposeTransport(entry.transport);
		if (entry.runtime) {
			disposeRuntime(entry.runtime, options);
		}
		this.deleteEntry(entry);
	}

	/**
	 * Release the renderer-side terminal runtime only. This detaches the xterm
	 * view and closes the WebSocket, but it does not tell host-service to kill
	 * the underlying PTY. Use this for pane/sidebar lifecycle cleanup.
	 */
	release(terminalId: string, instanceId?: string) {
		const entries = instanceId
			? [this.getEntry(terminalId, instanceId)].filter(
					(entry): entry is RegistryEntry => Boolean(entry),
				)
			: this.getEntries(terminalId);
		for (const entry of entries) {
			if (entry.held) {
				this.disposeEntry(entry, { persistedState: "preserve" });
				continue;
			}
			// Land frame-pending output first so snapshot and anchor agree.
			entry.transport._writeCoalescer?.flushSync();
			if (entry.runtime && !this.saveCopy(entry)) {
				this.warnPersistFailureOnce(entry.terminalId);
				continue;
			}
			this.clearPersistFailureWarning(entry.terminalId);
			// Persistence succeeded before any runtime or transport cleanup began.
			this.disposeEntry(entry, { persistedState: "preserve" });
		}
	}

	/** Saves what the terminal shows. False when it can't be read back whole. */
	private saveCopy(entry: RegistryEntry): boolean {
		const { runtime, transport } = entry;
		if (!runtime) return false;
		if (!this.maySave(entry)) return true;
		const output = transport._outputCount;
		const agent = savedCopies.agentOf(entry.terminalId);
		if (
			!tryPersistRuntimeState(
				runtime,
				getCurrentAt(transport),
				this.anchorOf(entry),
				transport._screenProven,
			)
		) {
			return false;
		}
		entry.savedOutput = output;
		entry.savedAgent = agent;
		entry.savedAt = Date.now();
		return true;
	}

	private maySave(entry: RegistryEntry): boolean {
		return (
			entry.keepsCopy &&
			entry.account === savedCopies.account &&
			!awaitsHistory(entry)
		);
	}

	/** Off the tab switch, and not at all when the user comes straight back. */
	private saveAfterLeaving(entry: RegistryEntry) {
		const { runtime } = entry;
		const key = this.getEntryKey(entry.terminalId, entry.instanceId);
		const isAway = () =>
			this.entries.get(key) === entry &&
			entry.runtime === runtime &&
			runtime?.container === null;
		setTimeout(() => void this.saveOnceParsed(entry, isAway), this.leaveSaveMs);
	}

	private isParsed({ runtime, transport }: RegistryEntry): boolean {
		return (
			runtime?.gate.pending === 0 &&
			(transport._writeCoalescer?.isIdle() ?? true)
		);
	}

	/** Keeps the last copy when the output never lets up: it still has its position. */
	private async saveOnceParsed(
		entry: RegistryEntry,
		stillWanted: () => boolean = () => true,
	) {
		const { runtime, transport } = entry;
		if (!runtime) return;
		const key = this.getEntryKey(entry.terminalId, entry.instanceId);
		for (let tries = 0; tries < SAVE_TRIES; tries++) {
			if (
				!stillWanted() ||
				this.entries.get(key) !== entry ||
				entry.runtime !== runtime
			) {
				return;
			}
			if (this.isParsed(entry)) {
				this.saveCopy(entry);
				return;
			}
			transport._writeCoalescer?.flushSync();
			try {
				await new Promise<void>((parsed) => runtime.terminal.write("", parsed));
			} catch {
				// xterm refuses more once too much waits to be parsed.
				return;
			}
			// The gate releases a write right after its callback returns.
			await Promise.resolve();
		}
	}

	/** Fleet: live terminals with something no copy holds yet, for the schedule. */
	unsavedTerminals(): UnsavedTerminal[] {
		if (!this.savedCopies) return [];
		const unsaved: UnsavedTerminal[] = [];
		for (const entry of this.entries.values()) {
			const { runtime, transport } = entry;
			if (!runtime || entry.held || entry.copy || !this.maySave(entry)) {
				continue;
			}
			const isShown = runtime.container !== null;
			const isChanged =
				transport._outputCount !== entry.savedOutput ||
				savedCopies.agentOf(entry.terminalId) !== entry.savedAgent;
			if (!isChanged && !isShown) continue;
			unsaved.push({
				isShown,
				isChanged,
				isIdle: this.isParsed(entry),
				savedAt: entry.savedAt,
				usedAt: entry.lastUsedAt,
				typedAt: transport._lastInputAt,
				save: () => {
					this.saveCopy(entry);
				},
				saveOnceParsed: () => this.saveOnceParsed(entry),
			});
		}
		return unsaved;
	}

	/**
	 * The position a snapshot taken now holds. Null while the parser still has
	 * bytes that were counted: the snapshot would restore short, and catch-up
	 * would never refill the gap. No anchor degrades to the safe reanchor path.
	 */
	private anchorOf(entry: RegistryEntry) {
		return this.isParsed(entry)
			? getPersistableSeqAnchor(entry.transport)
			: null;
	}

	private warnPersistFailureOnce(terminalId: string) {
		// HMR can preserve a registry instance created before this field existed.
		this.persistFailureWarnedTerminalIds ??= new Set<string>();
		if (this.persistFailureWarnedTerminalIds.has(terminalId)) return;
		this.persistFailureWarnedTerminalIds.add(terminalId);
		console.warn(
			`[terminal-registry] state persist failed for ${terminalId}; keeping runtime alive`,
		);
	}

	private clearPersistFailureWarning(terminalId: string) {
		this.persistFailureWarnedTerminalIds?.delete(terminalId);
	}

	/**
	 * Kill the host-service terminal session and remove all renderer-side state.
	 * This is destructive and should only be used from explicit kill actions.
	 */
	dispose(terminalId: string) {
		for (const entry of this.getEntries(terminalId)) {
			sendDispose(entry.transport);
			this.disposeEntry(entry);
		}
		// Eviction deletes the live registry entry but deliberately leaves its
		// copy behind. Closing that pane must still remove it.
		clearPersistedRuntimeState(terminalId);
	}

	getSelection(terminalId: string, instanceId?: string): string {
		const entry = this.getEntry(terminalId, instanceId);
		return entry?.runtime
			? getTerminalSelectionForCopy(entry.runtime.terminal)
			: "";
	}

	clear(terminalId: string, instanceId?: string): void {
		const entry = this.getEntry(terminalId, instanceId);
		entry?.runtime?.terminal.clear();
	}

	scrollToBottom(terminalId: string, instanceId?: string): void {
		const entry = this.getEntry(terminalId, instanceId);
		entry?.runtime?.terminal.scrollToBottom();
	}

	paste(terminalId: string, text: string, instanceId?: string): void {
		const entry = this.getEntry(terminalId, instanceId);
		const terminal = entry?.runtime?.terminal;
		if (terminal) pasteUserText(terminal, text);
	}

	findNext(terminalId: string, query: string, instanceId?: string): boolean {
		const entry = this.getEntry(terminalId, instanceId);
		return entry?.runtime?.searchAddon?.findNext(query) ?? false;
	}

	findPrevious(
		terminalId: string,
		query: string,
		instanceId?: string,
	): boolean {
		const entry = this.getEntry(terminalId, instanceId);
		return entry?.runtime?.searchAddon?.findPrevious(query) ?? false;
	}

	clearSearch(terminalId: string, instanceId?: string): void {
		const entry = this.getEntry(terminalId, instanceId);
		entry?.runtime?.searchAddon?.clearDecorations();
	}

	getTerminal(terminalId: string, instanceId?: string) {
		return this.getEntry(terminalId, instanceId)?.runtime?.terminal ?? null;
	}

	getDimensions(
		terminalId: string,
		instanceId?: string,
	): { cols: number; rows: number } | null {
		const terminal = this.getTerminal(terminalId, instanceId);
		return terminal ? { cols: terminal.cols, rows: terminal.rows } : null;
	}

	getSearchAddon(terminalId: string, instanceId?: string): SearchAddon | null {
		return this.getEntry(terminalId, instanceId)?.runtime?.searchAddon ?? null;
	}

	getProgressAddon(
		terminalId: string,
		instanceId?: string,
	): ProgressAddon | null {
		return (
			this.getEntry(terminalId, instanceId)?.runtime?.progressAddon ?? null
		);
	}

	getAllTerminalIds(): Set<string> {
		return new Set(this.entryKeysByTerminalId.keys());
	}

	/** Whether a terminal that was let attach is still in memory. */
	has(terminalId: string): boolean {
		return this.getEntries(terminalId).some(
			(entry) => entry.runtime !== null && !entry.held,
		);
	}

	getConnectionState(terminalId: string, instanceId?: string): ConnectionState {
		return (
			this.getEntry(terminalId, instanceId)?.transport.connectionState ??
			"disconnected"
		);
	}

	getTitle(terminalId: string, instanceId?: string): string | null | undefined {
		return this.getEntry(terminalId, instanceId)?.transport.title;
	}

	getLogs(
		terminalId: string,
		instanceId?: string,
	): readonly TerminalLogEntry[] {
		return this.getEntry(terminalId, instanceId)?.transport.logs ?? EMPTY_LOGS;
	}

	/**
	 * Why the connection is down, once the transport has stopped retrying.
	 * Null while healthy or still auto-reconnecting. Changes are announced
	 * through the state and log listeners (diagnosis flips always accompany a
	 * state change or a log push).
	 */
	getConnectionDiagnosis(
		terminalId: string,
		instanceId?: string,
	): TerminalFailureClassification | null {
		return (
			this.getEntry(terminalId, instanceId)?.transport.lastDiagnosis ?? null
		);
	}

	/**
	 * True when the transport has stopped retrying for good (access denied,
	 * fatal server error, PTY exit). A diagnosis without this still means the
	 * socket is auto-retrying — e.g. a wedged daemon that will self-heal.
	 */
	isConnectionTerminated(terminalId: string, instanceId?: string): boolean {
		return (
			this.getEntry(terminalId, instanceId)?.transport._terminated ?? false
		);
	}

	isNarrowedByOtherClient(terminalId: string, instanceId?: string): boolean {
		return (
			this.getEntry(terminalId, instanceId)?.transport.narrowedByOtherClient ??
			false
		);
	}

	/** Fleet: another window was used last and is bigger, so output waits. */
	isPausedByOtherClient(terminalId: string, instanceId?: string): boolean {
		return (
			this.getEntry(terminalId, instanceId)?.transport.pausedByOtherClient ??
			false
		);
	}

	onNarrowedChange(
		terminalId: string,
		listener: () => void,
		instanceId = terminalId,
	): () => void {
		const entry = this.getOrCreateEntry(terminalId, instanceId);
		entry.transport.narrowedListeners.add(listener);
		return () => {
			entry.transport.narrowedListeners.delete(listener);
		};
	}

	isSessionEnded(terminalId: string, instanceId?: string): boolean {
		return (
			this.getEntry(terminalId, instanceId)?.transport.sessionEnded ?? false
		);
	}

	/**
	 * Save an ended session's scrollback now: a host-service restart forgets
	 * the session, and a pane that was never parked has no other snapshot.
	 */
	persistEndedSession(terminalId: string, instanceId?: string): void {
		const entry = this.getEntry(terminalId, instanceId);
		const runtime = entry?.runtime;
		if (!entry?.transport.sessionEnded || !runtime) return;
		entry.transport._writeCoalescer?.flushSync();
		const key = this.getEntryKey(entry.terminalId, entry.instanceId);
		const save = () => {
			if (this.entries.get(key) !== entry || entry.runtime !== runtime) return;
			if (!this.saveCopy(entry)) {
				this.warnPersistFailureOnce(terminalId);
			}
		};
		// The gate releases this write right after its callback returns.
		runtime.terminal.write("", () => queueMicrotask(save));
	}

	endedCleanly(terminalId: string, instanceId?: string): boolean {
		const exitStatus = this.getEntry(terminalId, instanceId)?.transport
			.exitStatus;
		if (!exitStatus || exitStatus.signal !== 0) return false;
		return exitStatus.exitCode === 0 || exitStatus.shellExited === true;
	}

	prepareReplacement(
		terminalId: string,
		instanceId: string,
		notice: string,
	): (replacementId: string) => void {
		const previous = this.getEntry(terminalId, instanceId);
		let initialBuffer: string | undefined;
		if (previous?.transport.sessionEnded && previous.runtime) {
			try {
				const history = previous.runtime.serializeAddon.serialize({
					scrollback: 1000,
					excludeAltBuffer: true,
					excludeModes: true,
				});
				// DECSC: a prompt that restores the cursor (DECRC) and erases below
				// would otherwise land at home and wipe the history.
				initialBuffer = `${history}\r\n\x1b[0m${notice}\r\n\x1b7`;
			} catch (error) {
				console.warn(
					"Failed to retain terminal history for replacement",
					error,
				);
			}
		}
		return (replacementId) => {
			if (initialBuffer !== undefined)
				this.getOrCreateEntry(replacementId, instanceId).initialBuffer =
					initialBuffer;
		};
	}

	clearLogs(terminalId: string, instanceId?: string): void {
		const entry = this.getEntry(terminalId, instanceId);
		if (!entry) return;
		clearLogs(entry.transport);
	}

	onStateChange(
		terminalId: string,
		listener: () => void,
		instanceId = terminalId,
	): () => void {
		const entry = this.getOrCreateEntry(terminalId, instanceId);
		entry.transport.stateListeners.add(listener);
		return () => {
			entry.transport.stateListeners.delete(listener);
		};
	}

	/** Fleet: the user pressed Return in this pane. */
	onReturn(
		terminalId: string,
		listener: () => void,
		instanceId = terminalId,
	): () => void {
		const { returnListeners } = this.getOrCreateEntry(
			terminalId,
			instanceId,
		).transport;
		returnListeners.add(listener);
		return () => {
			returnListeners.delete(listener);
		};
	}

	onTitleChange(
		terminalId: string,
		listener: () => void,
		instanceId = terminalId,
	): () => void {
		const entry = this.getOrCreateEntry(terminalId, instanceId);
		entry.transport.titleListeners.add(listener);
		return () => {
			entry.transport.titleListeners.delete(listener);
		};
	}

	onLogsChange(
		terminalId: string,
		listener: () => void,
		instanceId = terminalId,
	): () => void {
		const entry = this.getOrCreateEntry(terminalId, instanceId);
		entry.transport.logListeners.add(listener);
		return () => {
			entry.transport.logListeners.delete(listener);
		};
	}
}

// Stable empty reference so useSyncExternalStore on a missing entry doesn't
// thrash from getSnapshot returning a fresh array each call.
const EMPTY_LOGS: readonly TerminalLogEntry[] = Object.freeze(
	[],
) as readonly [];

// In dev, preserve the singleton across Vite HMR so active WebSocket
// connections and xterm instances aren't orphaned on module re-evaluation.
// import.meta.hot is undefined in production so this is a plain `new` call.
export const terminalRuntimeRegistry: TerminalRuntimeRegistryImpl =
	(import.meta.hot?.data?.registry as
		| TerminalRuntimeRegistryImpl
		| undefined) ?? new TerminalRuntimeRegistryImpl();

if (import.meta.hot) {
	import.meta.hot.data.registry = terminalRuntimeRegistry;
}

export type { ConnectionState, LinkHoverInfo, TerminalLogEntry };
