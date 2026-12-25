// Fleet: asks the far host service who it is, over a link's Unix socket.
import { request } from "node:http";
import superjson, { type SuperJSONResult } from "superjson";
import type { HostProbe } from "./direct-link";

const PROBE_TIMEOUT_MS = 10_000;
const MAX_ANSWER_BYTES = 256 * 1024;

function ask(
	socketPath: string,
	procedure: string,
	headers: Record<string, string> = {},
): Promise<Record<string, unknown>> {
	return new Promise((resolve, reject) => {
		const call = request(
			{
				socketPath,
				path: `/trpc/${procedure}`,
				agent: false,
				timeout: PROBE_TIMEOUT_MS,
				headers: { host: "127.0.0.1", ...headers },
			},
			(response) => {
				let body = "";
				response.setEncoding("utf8");
				response.on("data", (chunk: string) => {
					body += chunk;
					if (body.length > MAX_ANSWER_BYTES) call.destroy();
				});
				response.on("error", reject);
				response.on("close", () => reject(new Error("answer cut short")));
				response.on("end", () => {
					try {
						const { result } = JSON.parse(body) as {
							result: { data: SuperJSONResult };
						};
						resolve(superjson.deserialize(result.data));
					} catch {
						reject(new Error(`unexpected answer (${response.statusCode})`));
					}
				});
			},
		);
		call.on("timeout", () => call.destroy(new Error("timed out")));
		call.on("error", reject);
		call.end();
	});
}

export const hostProbe: HostProbe = {
	async pid(socketPath) {
		return Number((await ask(socketPath, "health.check")).pid);
	},
	async hostId(socketPath, secret) {
		const info = await ask(socketPath, "host.info", {
			authorization: `Bearer ${secret}`,
		});
		return String(info.hostId);
	},
};
