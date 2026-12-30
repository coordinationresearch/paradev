// Fleet: `fetch`, with requests for a directly linked Mac sent straight to it.
import {
	DIRECT_HEADER,
	DIRECT_LOST,
	DIRECT_NOT_SENT,
} from "shared/types/direct-macs";
import { type DirectRoutes, parseHostUrl } from "./routes";

function canRepeat(body: BodyInit | null | undefined): boolean {
	return !(body instanceof ReadableStream);
}

function bearer(headers: Headers, url: URL): string | null {
	const header = headers.get("authorization");
	if (header) return header.replace(/^Bearer /i, "");
	return url.searchParams.get("token");
}

/** The same response, telling us when its connection is free again. */
function whenRead(response: Response, done: () => void): Response {
	if (!response.body) {
		done();
		return response;
	}
	const reader = response.body.getReader();
	// Read as it arrives: a caller that looks only at the status never reads it,
	// and the connection would count as busy for good.
	const pump = async (
		controller: ReadableStreamDefaultController<Uint8Array>,
	) => {
		try {
			for (;;) {
				const { done: ended, value } = await reader.read();
				if (ended) break;
				controller.enqueue(value);
			}
			controller.close();
		} catch (error) {
			controller.error(error);
		} finally {
			done();
		}
	};
	const body = new ReadableStream<Uint8Array>({
		start(controller) {
			void pump(controller);
		},
		cancel: (reason) => reader.cancel(reason),
	});
	const { status, statusText, headers, url } = response;
	return Object.defineProperty(
		new Response(body, { status, statusText, headers }),
		"url",
		{ value: url },
	);
}

export function createDirectFetch(
	original: typeof fetch,
	routes: DirectRoutes,
): typeof fetch {
	const direct = async (
		input: RequestInfo | URL,
		init?: RequestInit,
	): Promise<Response> => {
		const target =
			typeof input === "string" || input instanceof URL
				? parseHostUrl(String(input))
				: null;
		if (!target || !canRepeat(init?.body)) return original(input, init);

		const headers = new Headers(init?.headers);
		const route = routes.forHttp(target, bearer(headers, target.url));
		if (!route) return original(input, init);

		// The user's token never leaves for the gateway, which has no use for it.
		headers.delete("authorization");
		headers.set(DIRECT_HEADER, route.capability);
		const query = new URLSearchParams(target.url.search);
		query.delete("token");
		const search = query.size > 0 ? `?${query}` : "";
		const ended = routes.began(route.routingKey);
		let response: Response;
		try {
			response = await original(
				`http://127.0.0.1:${route.port}${target.path}${search}`,
				{ ...init, headers, credentials: "omit" },
			);
		} catch (error) {
			if (!init?.signal?.aborted) routes.distrust(route.routingKey);
			ended();
			throw error;
		}
		const verdict = response.headers.get(DIRECT_HEADER);
		if (verdict) ended();
		if (verdict === DIRECT_NOT_SENT) {
			routes.distrust(route.routingKey);
			return original(input, init);
		}
		if (verdict === DIRECT_LOST) {
			routes.distrust(route.routingKey);
			// The host may have run it, so it isn't repeated here. The words are
			// Chromium's: callers that retry reads look for them.
			throw new TypeError("Failed to fetch");
		}
		return whenRead(response, ended);
	};
	return Object.assign(direct, original) as typeof fetch;
}
