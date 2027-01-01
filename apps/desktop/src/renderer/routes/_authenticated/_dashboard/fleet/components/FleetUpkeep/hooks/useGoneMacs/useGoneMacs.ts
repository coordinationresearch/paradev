import { buildHostRoutingKey } from "@superset/shared/host-routing";
import { useEffect, useRef, useState } from "react";
import { useKnownHosts } from "renderer/hooks/known-hosts/useKnownHosts";
import { useActiveOrganizationId } from "renderer/hooks/useActiveOrganizationId";
import { electronTrpc } from "renderer/lib/electron-trpc";
import { useLocalHostService } from "renderer/routes/_authenticated/providers/LocalHostServiceProvider";
import {
	nextAbsent,
	settleAbsent,
	useGoneMacsStore,
} from "../../../../utils/goneMacs";

const isSame = (a: ReadonlySet<string>, b: ReadonlySet<string>) =>
	a.size === b.size && [...a].every((id) => b.has(id));

/**
 * Keeps the list of Macs that have been gone for `GONE_AFTER_MS`. Only the
 * relay says a Mac is absent, but its terminals still work over a direct link.
 */
export function useGoneMacs(): void {
	const { hosts } = useKnownHosts();
	const organizationId = useActiveOrganizationId();
	const { machineId } = useLocalHostService();
	const [linked, setLinked] = useState("");
	electronTrpc.window.onDirectMacs.useSubscription(undefined, {
		onData: ({ routes }) =>
			setLinked(
				routes
					.filter((route) => route.state === "up")
					.map((route) => route.routingKey)
					.sort()
					.join(),
			),
		onError: () => setLinked(""),
	});
	const absent = useRef<ReadonlyMap<string, number>>(new Map());
	const answered = useRef<Set<string>>(new Set());
	const organization = useRef(organizationId);
	useEffect(() => {
		if (organization.current !== organizationId) {
			organization.current = organizationId;
			absent.current = new Map();
			useGoneMacsStore.setState({
				gone: new Set(),
				pastLoads: new Set(),
				silent: new Set(),
			});
		}
		const links = new Set(linked.split(","));
		const readings = hosts
			.filter((host) => host.machineId !== machineId)
			.map(({ machineId: hostId, isOnline, isAbsent }) => ({
				hostId,
				isOnline:
					isOnline ||
					(organizationId !== null &&
						links.has(buildHostRoutingKey(organizationId, hostId))),
				isAbsent,
			}));
		for (const { hostId, isOnline } of readings) {
			if (isOnline) answered.current.add(hostId);
		}
		absent.current = nextAbsent(
			absent.current,
			readings,
			useGoneMacsStore.getState().gone,
			performance.now(),
		);
		let timer: ReturnType<typeof setTimeout> | undefined;
		const settle = () => {
			// Stands still while this Mac sleeps, so a wake can't end the wait.
			const { gone, pastLoads, silent, next } = settleAbsent(
				absent.current,
				answered.current,
				performance.now(),
			);
			const last = useGoneMacsStore.getState();
			if (
				!isSame(gone, last.gone) ||
				!isSame(pastLoads, last.pastLoads) ||
				!isSame(silent, last.silent)
			) {
				useGoneMacsStore.setState({
					gone: isSame(gone, last.gone) ? last.gone : gone,
					pastLoads: isSame(pastLoads, last.pastLoads)
						? last.pastLoads
						: pastLoads,
					silent: isSame(silent, last.silent) ? last.silent : silent,
				});
			}
			if (next !== null) timer = setTimeout(settle, next);
		};
		settle();
		return () => clearTimeout(timer);
	}, [hosts, linked, machineId, organizationId]);
}
