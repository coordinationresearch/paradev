// Fleet: `WebSocket`, with a directly linked Mac's terminals and chats dialled
// straight to it.
import { DIRECT_PROTOCOL } from "shared/types/direct-macs";
import { type DirectRoutes, parseHostUrl } from "./routes";

export function createDirectWebSocket(
	Original: typeof WebSocket,
	routes: DirectRoutes,
): typeof WebSocket {
	return new Proxy(Original, {
		construct(target, args: [string | URL, (string | string[])?], newTarget) {
			const [input, protocols] = args;
			const host = parseHostUrl(String(input));
			const route =
				host && (!protocols || protocols.length === 0)
					? routes.forSocket(host, host.url.searchParams.get("token"))
					: null;
			if (!host || !route) return Reflect.construct(target, args, newTarget);

			const query = new URLSearchParams(host.url.search);
			query.delete("token");
			const search = query.size > 0 ? `?${query}` : "";
			const socket: WebSocket = Reflect.construct(
				target,
				[
					`ws://127.0.0.1:${route.port}${host.path}${search}`,
					[DIRECT_PROTOCOL, route.capability],
				],
				newTarget,
			);
			let settled = false;
			socket.addEventListener("open", () => {
				settled = true;
			});
			// A pane that closed before it connected says nothing about the link.
			const close = socket.close.bind(socket);
			socket.close = (...reason) => {
				settled = true;
				close(...reason);
			};
			// Never opened: the caller's next dial should be the relay's.
			socket.addEventListener("close", () => {
				if (!settled) routes.distrust(route.routingKey);
			});
			return socket;
		},
	});
}

/** Whether an open socket is one of ours. */
export function isDirectSocketUrl(url: string): boolean {
	return url.startsWith("ws://127.0.0.1:");
}
