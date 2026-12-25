// Fleet: moves open terminals onto a link that came up, and off one that died.
import type { DirectRoutes } from "./routes";

const STEADY_MS = 10_000;
const TICK_MS = 1_000;

export interface TerminalMover {
	/** Moves a few of this host's terminals; false while some are still to move. */
	moveHost(routingKey: string, direct: boolean): boolean;
}

export function moveTerminals(
	routes: Pick<DirectRoutes, "all" | "onUpdate" | "usable">,
	mover: TerminalMover,
	schedule: (ms: number, run: () => void) => () => void = (ms, run) => {
		const timer = setTimeout(run, ms);
		return () => clearTimeout(timer);
	},
): () => void {
	const pending = new Map<string, () => void>();
	/** Where each Mac's terminals are, or are on their way to. */
	const target = new Map<string, "direct" | "relay">();

	const move = (routingKey: string, direct: boolean) => {
		if (direct && !routes.usable(routingKey)) {
			// Up, but not for this window yet: a redial would land on the relay.
			pending.set(
				routingKey,
				schedule(STEADY_MS, () => move(routingKey, direct)),
			);
		} else if (mover.moveHost(routingKey, direct)) pending.delete(routingKey);
		else {
			pending.set(
				routingKey,
				schedule(TICK_MS, () => move(routingKey, direct)),
			);
		}
	};
	const cancel = (routingKey: string) => {
		pending.get(routingKey)?.();
		pending.delete(routingKey);
	};
	const sync = () => {
		const states = new Map(routes.all().map((r) => [r.routingKey, r.state]));
		for (const key of new Set([...target.keys(), ...states.keys()])) {
			const state = states.get(key) ?? "off";
			if (state === "up") {
				if (target.get(key) === "direct") continue;
				cancel(key);
				target.set(key, "direct");
				pending.set(
					key,
					schedule(STEADY_MS, () => move(key, true)),
				);
			} else if (state === "down" || state === "off") {
				if (target.get(key) === "relay") continue;
				cancel(key);
				target.set(key, "relay");
				move(key, false);
			} else {
				// In doubt: moved terminals stay. The next `up` plans a new pass, for
				// the rest and for any that fell back meanwhile.
				cancel(key);
				target.delete(key);
			}
		}
	};
	const stop = routes.onUpdate(sync);
	sync();
	return () => {
		stop();
		for (const key of [...pending.keys()]) cancel(key);
		pending.clear();
	};
}
