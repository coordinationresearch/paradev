// Fleet: puts the direct links under this window's `fetch` and `WebSocket`.
// Callers keep the relay's address, so their caches, tokens and online status
// don't change with the path, and without a healthy link they get the original.
// Imported before anything that opens a connection.
import { env } from "../../env.renderer";
import { electronTrpcClient } from "../trpc-client";
import { createDirectFetch } from "./direct-fetch";
import { createDirectWebSocket } from "./direct-socket";
import { DirectRoutes, trustRelay } from "./routes";

const RECHECK_MS = 60_000;

const originalFetch = window.fetch.bind(window);
const ignore = () => {};

export const directRoutes = new DirectRoutes({
	fetch: originalFetch,
	now: Date.now,
	deadline: (ms) => AbortSignal.timeout(ms),
	main: {
		want: (routingKey, userId) =>
			void electronTrpcClient.window.wantDirectMac
				.mutate({ routingKey, userId })
				.catch(ignore),
		refuse: (routingKey) =>
			void electronTrpcClient.window.reportDirectMac
				.mutate({ routingKey, problem: "refused" })
				.catch(ignore),
		suspect: (routingKey) =>
			void electronTrpcClient.window.reportDirectMac
				.mutate({ routingKey, problem: "failed" })
				.catch(ignore),
	},
});

trustRelay(env.RELAY_URL);
window.fetch = createDirectFetch(originalFetch, directRoutes);
window.WebSocket = createDirectWebSocket(window.WebSocket, directRoutes);

electronTrpcClient.window.onDirectMacs.subscribe(undefined, {
	onData: (table) => directRoutes.update(table),
	// Main is gone or restarting: everything uses the relay.
	onError: () =>
		directRoutes.update({ enabled: false, hostIds: [], routes: [] }),
});
// Loaded late: it must not be here before the wrapped fetch is.
const freshToken = async () =>
	(await import("../auth-client")).ensureFreshJwt();
setInterval(() => void directRoutes.recheck(freshToken), RECHECK_MS);
window.addEventListener("online", () => {
	void electronTrpcClient.window.nudgeDirectMacs.mutate().catch(ignore);
});
