import { useEffect, useRef } from "react";
import { replayForwardedKey } from "renderer/hotkeys";
import { electronTrpcClient } from "renderer/lib/trpc-client";
import { browserRuntimeRegistry } from "renderer/routes/_authenticated/_dashboard/workspace/$workspaceId/hooks/usePaneRegistry/components/BrowserPane/browserRuntimeRegistry";
import { BrowserErrorOverlay } from "renderer/routes/_authenticated/_dashboard/workspace/$workspaceId/hooks/usePaneRegistry/components/BrowserPane/components/BrowserErrorOverlay";
import { useBrowserState } from "renderer/routes/_authenticated/_dashboard/workspace/$workspaceId/hooks/usePaneRegistry/components/BrowserPane/hooks/useBrowserState";
import { replayWithKeyboardHandOff } from "renderer/routes/_authenticated/_dashboard/workspace/$workspaceId/hooks/usePaneRegistry/components/BrowserPane/utils/keyboardHandOff";
import { useCollections } from "renderer/routes/_authenticated/providers/CollectionsProvider";
import { persistBrowserPaneState } from "renderer/routes/_authenticated/utils/persistBrowserPaneState";
import { runPaneLayoutOp } from "renderer/routes/_authenticated/utils/runPaneLayoutOp";
import { focusTileFrame } from "../../../../utils/tileFocus";
import { type SiteView, siteKey } from "../../../../utils/tileViews";

/**
 * A session's website in a tile: the browser its workspace page shows, with its
 * sign-ins and scroll. Mount it with the pane's id as its key.
 */
export function TileSite({
	workspaceId,
	site,
	onShow,
	onClosed,
}: {
	workspaceId: string;
	site: SiteView;
	onShow: (key: string) => void;
	onClosed: () => void;
}) {
	const { paneId } = site;
	const placeholderRef = useRef<HTMLDivElement | null>(null);
	const collections = useCollections();
	const state = useBrowserState(paneId);
	const firstUrlRef = useRef(site.url);
	const onClosedRef = useRef(onClosed);
	onClosedRef.current = onClosed;
	const onShowRef = useRef(onShow);
	onShowRef.current = onShow;

	useEffect(() => {
		const placeholder = placeholderRef.current;
		if (!placeholder) return;
		browserRuntimeRegistry.attach(
			paneId,
			placeholder,
			firstUrlRef.current,
			workspaceId,
			persistBrowserPaneState(collections, workspaceId, paneId),
			() => onClosedRef.current(),
		);
		return () => browserRuntimeRegistry.detach(paneId);
	}, [collections, workspaceId, paneId]);

	useEffect(() => {
		const { browser } = electronTrpcClient;
		const subscriptions = [
			browser.onPaneFocus.subscribe(
				{ paneId },
				{ onData: () => focusTileFrame(workspaceId) },
			),
			browser.onKeyForward.subscribe(
				{ paneId },
				{
					onData: (key) =>
						replayWithKeyboardHandOff({
							replay: () => replayForwardedKey(key),
							focusHost: () => void browser.focusHost.mutate(),
						}),
				},
			),
			browser.onReloadPane.subscribe(
				{ paneId },
				{ onData: () => browserRuntimeRegistry.reload(paneId) },
			),
			browser.onNewWindow.subscribe(
				{ paneId },
				{
					onData: ({ url }: { url: string }) => {
						const opened = runPaneLayoutOp(collections, workspaceId, {
							type: "open",
							tool: "browser",
							url,
							background: true,
						});
						if (opened.paneId) onShowRef.current(siteKey(opened.paneId));
					},
				},
			),
		];
		return () => {
			for (const subscription of subscriptions) subscription.unsubscribe();
		};
	}, [collections, workspaceId, paneId]);

	return (
		<div ref={placeholderRef} className="relative h-full w-full">
			{state.error && !state.isLoading && (
				<BrowserErrorOverlay
					error={state.error}
					onRetry={() => browserRuntimeRegistry.reload(paneId)}
				/>
			)}
		</div>
	);
}
