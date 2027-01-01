import { useLingui } from "@lingui/react/macro";
import { usePageComments } from "@superset/cloud-client";
import { errorMessage } from "@superset/i18n/errors";
import { pageCommentUser } from "@superset/shared/page-comments";
import type { PageLinkClick } from "@superset/shared/page-comments-runtime";
import { pagePresenceUrl } from "@superset/shared/page-presence";
import { pageStorageSocketUrl } from "@superset/shared/page-storage-ticket";
import {
	AllCommentsButton,
	CommentProvider,
	CommentsPanel,
	type PageToolHost,
	PageVersionBanner,
} from "@superset/ui/page-comments";
import { toast } from "@superset/ui/sonner";
import { Spinner } from "@superset/ui/spinner";
import { TRPCClientError } from "@trpc/client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { env } from "renderer/env.renderer";
import { useDispatchChord, useHotkey } from "renderer/hotkeys";
import { authClient, ensureFreshJwt, getJwt } from "renderer/lib/auth-client";
import { cloudTrpc, cloudTrpcClient } from "renderer/lib/cloud-trpc";
import { electronTrpcClient } from "renderer/lib/trpc-client";
import { usePaneHotkeyEnabled } from "renderer/routes/_authenticated/_dashboard/hooks/usePaneHotkeyEnabled";
import { usePluginMutations } from "renderer/routes/_authenticated/_dashboard/hooks/usePluginMutations";
import { canonicalizeChord } from "shared/hotkey-chord";
import { CommentDeepLink } from "./components/CommentDeepLink";
import { GlassPageView } from "./components/GlassPageView";
import { MarkCommentsRead } from "./components/MarkCommentsRead";
import { PageViewerMessage } from "./components/PageViewerMessage";
import { useFirstShown } from "./hooks/useFirstShown";
import { usePageUpdates } from "./hooks/usePageUpdates";
import { useReplacedVersion } from "./hooks/useReplacedVersion";

const scrollPositions = new Map<string, number>();

interface ResolvedPage {
	id: string;
	slug: string;
	title: string | null;
}

interface PageViewerProps {
	slug: string;
	pageId?: string;
	title?: string;
	commentsEnabled: boolean;
	onCommentsEnabledChange: (enabled: boolean) => void;
	onResolved?: (page: ResolvedPage) => void;
	onFramePointerDown?: () => void;
	initialThreadId?: string | null;
	initialPanelOpen?: boolean;
	onLinkClick?: (click: PageLinkClick) => void;
	version?: number | null;
	onExitPreview?: () => void;
	/** A newer version took this one's place by itself. */
	onReplaced?: (version: number) => void;
	/** Whether the find shortcut belongs to this viewer: its pane is focused. */
	findActive?: boolean;
	/** Fleet: false while its tab is hidden, when the user isn't reading it. */
	isShown?: boolean;
}

export function PageViewer({
	slug,
	pageId,
	title,
	commentsEnabled,
	onCommentsEnabledChange,
	onResolved,
	onFramePointerDown,
	initialThreadId = null,
	initialPanelOpen = false,
	onLinkClick = (click) => {
		void electronTrpcClient.external.openUrl
			.mutate(click.url)
			.catch(console.error);
	},
	version,
	onExitPreview,
	onReplaced,
	findActive = false,
	isShown = true,
}: PageViewerProps) {
	const { t } = useLingui();
	const [findRequest, setFindRequest] = useState(0);
	const findEnabled = usePaneHotkeyEnabled(findActive);
	useHotkey("FIND_IN_PAGE", () => setFindRequest((count) => count + 1), {
		enabled: findEnabled,
	});
	const findChord = useDispatchChord("FIND_IN_PAGE");
	const find = useMemo(
		() => ({
			request: findRequest,
			chords: findEnabled && findChord ? [canonicalizeChord(findChord)] : [],
		}),
		[findEnabled, findChord, findRequest],
	);
	const { data: session } = authClient.useSession();
	const pageRef = useMemo(
		() => (pageId ? { id: pageId } : { slug }),
		[pageId, slug],
	);
	const pull = cloudTrpc.page.pull.useQuery({
		...pageRef,
		...(version ? { version } : {}),
	});
	const resolvedPageId = pageId ?? pull.data?.id;
	const resolvedTitle = title ?? pull.data?.title ?? slug;
	const user = useMemo(
		() => pageCommentUser(session, t({ message: "You" })),
		[session, t],
	);
	const store = usePageComments({
		pageId: resolvedPageId ?? "",
		version: pull.data?.version ?? 0,
		user,
		onError: (error) => toast.error(errorMessage(error)),
	});
	const storageTicket = useCallback(
		() =>
			pageStorageSocketUrl({
				pageId: resolvedPageId ?? "",
				realtimeUrl: env.REALTIME_URL,
				token: async () => getJwt(),
			}),
		[resolvedPageId],
	);
	const pluginMutations = usePluginMutations();
	const firstShown = useFirstShown(isShown);
	const toolHost = useMemo<PageToolHost | undefined>(
		() =>
			resolvedPageId
				? {
						// A page loaded in a tab the user hasn't opened runs no tool and asks the user
						// nothing: its calls wait for the user's first look.
						callTool: async (request) => {
							await firstShown;
							return cloudTrpcClient.page.callTool.mutate({
								pageId: resolvedPageId,
								...request,
							});
						},
						grant: async (input) => {
							await cloudTrpcClient.page.grantTool.mutate({
								pageId: resolvedPageId,
								...input,
							});
						},
						install: async (plugin) => {
							if (!(await pluginMutations.install(plugin))) {
								throw new Error(`${plugin} was not installed`);
							}
						},
						openUrl: (url) => {
							void electronTrpcClient.external.openUrl
								.mutate(url)
								.catch(console.error);
						},
					}
				: undefined,
		[resolvedPageId, pluginMutations.install, firstShown],
	);
	const presenceUrl = useCallback(async () => {
		const token = await ensureFreshJwt();
		return token && resolvedPageId
			? pagePresenceUrl({
					realtimeUrl: env.REALTIME_URL,
					pageId: resolvedPageId,
					token,
				})
			: null;
	}, [resolvedPageId]);
	const previewing = Boolean(
		pull.data &&
			pull.data.servedVersion !== null &&
			pull.data.version !== pull.data.servedVersion,
	);
	const { onPublished } = usePageUpdates({
		pageRef,
		pageId: resolvedPageId,
		slug,
		shownVersion: pull.data?.version,
		pinnedVersion: version,
		previewing,
		onUnpin: onExitPreview,
	});
	useReplacedVersion(version ? undefined : pull.data, onReplaced);
	// Hidden, it's out of the page's presence and hears of no new version.
	const wasHidden = useRef(!isShown);
	useEffect(() => {
		if (isShown && wasHidden.current) onPublished();
		wasHidden.current = !isShown;
	}, [isShown, onPublished]);
	const scrollKey = `${resolvedPageId ?? slug}:${pull.data?.version ?? 0}`;

	const onResolvedRef = useRef(onResolved);
	onResolvedRef.current = onResolved;
	const resolved = pull.data;
	useEffect(() => {
		if (!resolved) return;
		onResolvedRef.current?.({
			id: resolved.id,
			slug: resolved.slug,
			title: resolved.title ?? null,
		});
	}, [resolved]);

	if (pull.error) {
		const missing =
			pull.error instanceof TRPCClientError &&
			pull.error.data?.code === "NOT_FOUND";
		return (
			<PageViewerMessage
				title={
					missing
						? t({
								message: "This page no longer exists",
							})
						: t({
								message: "This page could not be opened",
							})
				}
				description={
					missing
						? t({
								message:
									"It may have been deleted, or it belongs to another organization.",
							})
						: pull.error.message
				}
			/>
		);
	}

	if (!pull.data) {
		return (
			<div className="flex h-full w-full items-center justify-center">
				<Spinner className="size-4" />
			</div>
		);
	}

	return (
		<CommentProvider
			key={resolvedPageId}
			store={store}
			enabled={commentsEnabled && !previewing}
			onEnabledChange={onCommentsEnabledChange}
			user={user}
			pageOwnerId={pull.data?.createdByUserId}
		>
			<CommentDeepLink
				threadId={initialThreadId}
				openPanel={initialPanelOpen}
			/>
			{resolvedPageId ? <MarkCommentsRead pageId={resolvedPageId} /> : null}
			<div className="flex h-full w-full flex-col">
				{previewing && onExitPreview ? (
					<PageVersionBanner
						version={pull.data.version}
						onExit={onExitPreview}
					/>
				) : null}
				<div className="relative flex min-h-0 w-full flex-1">
					<div className="min-h-0 min-w-0 flex-1">
						<GlassPageView
							pageId={resolvedPageId}
							pinchZoomEnabled
							src={pull.data.viewUrl}
							title={resolvedTitle}
							initialScrollY={scrollPositions.get(scrollKey) ?? 0}
							onScrollYChange={(y) => scrollPositions.set(scrollKey, y)}
							onFramePointerDown={onFramePointerDown}
							onLinkClick={onLinkClick}
							find={find}
							{...(resolvedPageId && isShown
								? { presenceUrl, onPublished }
								: {})}
							{...(resolvedPageId && !previewing
								? { storageTicket, toolHost }
								: {})}
						/>
					</div>
					<AllCommentsButton />
					<CommentsPanel servedVersion={pull.data?.version ?? null} />
				</div>
			</div>
		</CommentProvider>
	);
}
