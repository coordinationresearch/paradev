import { probeRelayHost } from "@superset/workspace-client";
import { useCallback, useEffect, useState } from "react";
import { env } from "renderer/env.renderer";

const GIVE_UP_MS = 3_000;
const ASK_AGAIN_MS = 10_000;

/** True as soon as one says so. An ask that fails is no answer. */
export function answersAny(
	asks: readonly (() => Promise<boolean>)[],
): Promise<boolean> {
	return Promise.any(
		asks.map(async (ask) => {
			if (!(await ask())) throw new Error("no answer");
			return true;
		}),
	).catch(() => false);
}

/** Two servers, so one that is down doesn't read as this Mac's internet. */
function internetAnswers(hostUrl: string): Promise<boolean> {
	return answersAny([
		async () => (await probeRelayHost(hostUrl.replace(/^http/, "ws"))) !== null,
		async () => {
			await fetch(env.NEXT_PUBLIC_API_URL, {
				mode: "no-cors",
				cache: "no-store",
				signal: AbortSignal.timeout(GIVE_UP_MS),
			});
			return true;
		},
	]);
}

/**
 * Whether this Mac's own internet is why another Mac doesn't answer. It asks
 * only while `isAsked`, so nothing is sent once a workspace is live.
 */
export function useInternetDown(
	hostUrl: string,
	isAsked: boolean,
): { isInternetDown: boolean; askAgain: () => void } {
	const [isDown, setIsDown] = useState(false);
	const [turn, setTurn] = useState(0);
	// biome-ignore lint/correctness/useExhaustiveDependencies: a new turn asks at once.
	useEffect(() => {
		if (!isAsked) {
			setIsDown(false);
			return;
		}
		let isOver = false;
		let timer: ReturnType<typeof setTimeout> | undefined;
		const ask = async () => {
			const answers = navigator.onLine && (await internetAnswers(hostUrl));
			if (isOver) return;
			setIsDown(!answers);
			timer = setTimeout(ask, ASK_AGAIN_MS);
		};
		void ask();
		return () => {
			isOver = true;
			clearTimeout(timer);
		};
	}, [hostUrl, isAsked, turn]);
	const askAgain = useCallback(() => setTurn((last) => last + 1), []);
	useEffect(() => {
		if (!isAsked) return;
		window.addEventListener("online", askAgain);
		window.addEventListener("offline", askAgain);
		return () => {
			window.removeEventListener("online", askAgain);
			window.removeEventListener("offline", askAgain);
		};
	}, [isAsked, askAgain]);
	return { isInternetDown: isDown, askAgain };
}
