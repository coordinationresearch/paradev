import { useLingui } from "@lingui/react/macro";
import { formatAge } from "@superset/i18n/format";
import { Spinner } from "@superset/ui/spinner";
import { cn } from "@superset/ui/utils";
import { StatusIndicator } from "renderer/screens/main/components/StatusIndicator";
import type {
	AgentTreeRow,
	AgentTreeStatus,
} from "../../../../utils/agentTree";
import { engineLabel } from "../../../../utils/engineLabel";
import { rowIndent } from "../../utils/rowIndent";

const DOT = {
	waiting: "permission",
	failed: "failed",
	ready: "review",
} as const satisfies Partial<Record<AgentTreeStatus, string>>;

function StatusMark({ status }: { status: AgentTreeStatus }) {
	if (status === "working" || status === "starting") {
		return (
			<Spinner
				aria-hidden
				className={cn(
					"size-3 text-muted-foreground",
					status === "starting" && "opacity-50",
				)}
			/>
		);
	}
	if (status === "ended" || status === "unknown") {
		return (
			<span
				className={cn(
					"size-1.5 rounded-full border border-muted-foreground/60",
					status === "ended" && "bg-muted-foreground/60",
				)}
			/>
		);
	}
	return <StatusIndicator status={DOT[status]} />;
}

export function FleetAgentRow({
	row,
	elsewhere,
	now,
	selected,
	onOpen,
}: {
	row: AgentTreeRow;
	elsewhere: boolean;
	now: number;
	selected: boolean;
	onOpen: (row: AgentTreeRow) => void;
}) {
	const { t } = useLingui();
	const statusText = {
		waiting: t({ message: "Needs you", context: "agent status" }),
		failed: t({ message: "Failed", context: "agent status" }),
		ready: t({ message: "Ready", context: "agent status" }),
		ended: t({ message: "Done", context: "subagent status" }),
		unknown: row.reachable
			? t({ message: "No news", context: "agent status" })
			: t({ message: "Offline", context: "agent status" }),
		starting: t({ message: "Starting", context: "agent status" }),
		working: t({ message: "Working", context: "agent status" }),
	}[row.status];
	const active = row.status === "working" || row.status === "starting";
	const engine = engineLabel(row.engine);
	const name =
		row.name ||
		(row.kind === "subagent"
			? t({ message: "Subagent" })
			: t({ message: "Agent" }));
	const inParent = row.kind === "subagent";
	const detail = [
		engine === name ? undefined : engine,
		row.current || inParent || row.workspaceName === name
			? undefined
			: row.workspaceName,
		elsewhere && !inParent ? row.hostName : undefined,
	]
		.filter(Boolean)
		.join(" · ");
	const canOpen =
		row.kind === "run"
			? row.link !== undefined
			: row.reachable && !row.archived && row.status !== "ended";

	return (
		<button
			type="button"
			disabled={!canOpen}
			aria-current={selected || undefined}
			onClick={() => onOpen(row)}
			style={{ paddingLeft: 8 + rowIndent(row.depth) }}
			className={cn(
				"flex min-h-7 w-full items-center gap-2 rounded-sm py-0.5 pr-2 text-left text-xs outline-none transition-colors enabled:hover:bg-accent focus-visible:bg-accent",
				selected && "bg-accent",
				(row.status === "ended" || row.status === "unknown") && "opacity-60",
			)}
		>
			<span className="flex size-3.5 shrink-0 items-center justify-center">
				<StatusMark status={row.status} />
			</span>
			<span className="flex min-w-0 flex-1 flex-col">
				<span className="truncate text-foreground" title={name}>
					{name}
				</span>
				{detail && (
					<span className="truncate text-[11px] text-muted-foreground/70">
						{detail}
					</span>
				)}
			</span>
			<span
				className={cn(
					"shrink-0 text-[11px] tabular-nums",
					row.status === "waiting"
						? "font-medium text-yellow-700 dark:text-yellow-400"
						: "text-muted-foreground/70",
				)}
			>
				{active ? (
					<>
						<span className="sr-only">{statusText} </span>
						{formatAge(row.startedAtMs, now)}
					</>
				) : (
					statusText
				)}
			</span>
		</button>
	);
}
