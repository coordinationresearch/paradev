"use client";

import { type Ref, useState } from "react";
import { cn } from "../../../../lib/utils";
import { Spinner } from "../../../ui/spinner";

export interface PageGlass {
	/** The theme of the glass behind the page; null for none. */
	theme: "dark" | "light" | null;
	/** The page has no ground of its own, so the frame shows none either. */
	isClear: boolean;
}

interface PageFrameProps {
	src: string;
	title: string;
	ref?: Ref<HTMLIFrameElement>;
	onLoad?: () => void;
	ready?: boolean;
	glass?: PageGlass;
}

/**
 * The page is served from its own origin, so `allow-same-origin` gives it a
 * real origin of its own (storage, cookies scoped to that one page) without
 * ever being ours. The omissions are the policy: no top navigation, and
 * popups stay sandboxed.
 */
export function PageFrame({
	src,
	title,
	ref,
	onLoad,
	ready,
	glass,
}: PageFrameProps) {
	const [loadedSrc, setLoadedSrc] = useState<string | null>(null);
	// `ready` covers the one case `load` cannot: the server-rendered frame
	// finished before hydration, so React never saw its load event. Once any
	// load has been observed, every later src swap gets a real one, and the
	// handshake must not reveal a frame that is still loading.
	const loaded = loadedSrc === src || (ready === true && loadedSrc === null);

	const isGlass = Boolean(glass?.theme && (glass.isClear || !loaded));

	return (
		<div className={cn("relative h-full w-full", !isGlass && "bg-background")}>
			<iframe
				ref={ref}
				onLoad={() => {
					setLoadedSrc(src);
					onLoad?.();
				}}
				title={title}
				src={src}
				sandbox="allow-scripts allow-same-origin allow-forms allow-popups allow-modals allow-downloads"
				referrerPolicy="no-referrer"
				allow="fullscreen"
				// Chromium paints a frame solid when its page has another color-scheme.
				style={{ colorScheme: glass?.theme ?? undefined }}
				className={cn(
					"h-full w-full border-0",
					!isGlass && "bg-background",
					loaded ? "opacity-100" : "opacity-0",
				)}
			/>

			{loaded ? null : (
				<div className="pointer-events-none absolute inset-0 flex items-center justify-center">
					<Spinner className="size-4 text-muted-foreground" />
				</div>
			)}
		</div>
	);
}
