interface ListEvent {
	type: string;
	query: { queryKey: readonly unknown[]; state: { data?: unknown } };
	action?: { type: string; manual?: boolean };
}

interface Row {
	id: string;
	archivedAt?: unknown;
}

export interface CopiesToDrop {
	hostId: string;
	archived: string[];
	/** Every workspace the host still has. Null when it didn't just say so. */
	present: string[] | null;
}

/**
 * What a change to a host's workspace list says about its saved copies. Only
 * the host's own answer tells which workspaces are gone: a write by this
 * window can leave one out, but one it marks archived is archived.
 */
export function copiesToDrop(event: ListEvent): CopiesToDrop | null {
	const [scope, kind, list, , hostId] = event.query.queryKey;
	if (scope !== "host-service" || kind !== "workspaces" || list !== "list") {
		return null;
	}
	if (event.type !== "updated" || event.action?.type !== "success") return null;
	const rows = event.query.state.data;
	if (typeof hostId !== "string" || !Array.isArray(rows)) return null;
	const isArchived = (row: Row) => row.archivedAt != null;
	const archived = (rows as Row[]).filter(isArchived).map((row) => row.id);
	if (event.action.manual) {
		return archived.length > 0 ? { hostId, archived, present: null } : null;
	}
	const present = (rows as Row[])
		.filter((row) => !isArchived(row))
		.map((row) => row.id);
	return { hostId, archived, present };
}
