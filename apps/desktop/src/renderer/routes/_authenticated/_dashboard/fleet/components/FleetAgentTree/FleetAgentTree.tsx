import { Trans } from "@lingui/react/macro";
import type { ReactNode } from "react";
import type { AgentTree, AgentTreeRow } from "../../utils/agentTree";
import { FleetAgentRow } from "./components/FleetAgentRow";
import { rowIndent } from "./utils/rowIndent";

export function FleetAgentTree({
	tree,
	hostId,
	now,
	selectedKey,
	onOpen,
	onShowAll,
	renderRow,
}: {
	tree: AgentTree;
	/** The Mac of the workspace on screen. A row names its Mac only when it is another one. */
	hostId: string;
	now: number;
	selectedKey?: string;
	onOpen: (row: AgentTreeRow) => void;
	onShowAll?: () => void;
	/** Draws a row its own way, or returns nothing for the usual one. */
	renderRow?: (row: AgentTreeRow) => ReactNode;
}) {
	const { hidden } = tree;
	return (
		<>
			<ul>
				{tree.rows.map((row) => {
					const own = renderRow?.(row);
					return (
						<li key={row.key}>
							{own ? (
								<div style={{ paddingLeft: rowIndent(row.depth) }}>{own}</div>
							) : (
								<FleetAgentRow
									row={row}
									elsewhere={row.hostId !== hostId}
									now={now}
									selected={row.key === selectedKey}
									onOpen={onOpen}
								/>
							)}
						</li>
					);
				})}
			</ul>
			{hidden > 0 &&
				(onShowAll ? (
					<button
						type="button"
						onClick={onShowAll}
						className="flex min-h-7 w-full items-center rounded-sm px-2 text-left text-[11px] text-muted-foreground outline-none transition-colors hover:bg-accent hover:text-foreground focus-visible:bg-accent"
					>
						<Trans>Show {hidden} more</Trans>
					</button>
				) : (
					<p className="px-2 py-1 text-[11px] text-muted-foreground/70">
						<Trans>{hidden} more not shown</Trans>
					</p>
				))}
		</>
	);
}
