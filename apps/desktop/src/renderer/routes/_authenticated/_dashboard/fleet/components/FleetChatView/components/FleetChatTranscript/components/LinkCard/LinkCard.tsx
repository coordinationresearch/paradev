import { Trans } from "@lingui/react/macro";
import { useFormat } from "@superset/i18n/react";
import { useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { LuArrowDownLeft, LuArrowUpRight } from "react-icons/lu";
import { navigateToWorkspace } from "renderer/routes/_authenticated/_dashboard/utils/workspace-navigation";
import { useHostWorkspacesSelector } from "renderer/routes/_authenticated/providers/HostWorkspacesProvider";
import { readName } from "../../../../../../utils/queue";
import { splitFace } from "../../../../../../utils/sessionHead";
import type { LinkCard as Card } from "../../../../../../utils/sessionLinks";
import { FleetSessionLink } from "../../../../../FleetSessionLink";
import { LinkCardLine } from "./components/LinkCardLine";

/** More than this many at once, and the first ones wait behind a button. */
const SHOWN = 3;
const CLOCK = { hour: "numeric", minute: "2-digit" } as const;
const DAY_AND_CLOCK = { ...CLOCK, month: "short", day: "numeric" } as const;

/** What this session and another one said to each other, where it happened. */
export function LinkCard({ card }: { card: Card }) {
	const { formatDateTime } = useFormat();
	const navigate = useNavigate();
	const [showsAll, setShowsAll] = useState(false);
	const session = useHostWorkspacesSelector(({ findWorkspace }) =>
		findWorkspace(card.sessionId),
	);
	const isToday =
		new Date(card.at).toDateString() === new Date().toDateString();
	const isSent = card.lines.every(({ kind }) => kind === "out");
	const lines = showsAll ? card.lines : card.lines.slice(-SHOWN);
	const hiddenCount = card.lines.length - lines.length;
	const { face, rest } = splitFace(session ? readName(session.name).title : "");
	const Arrow = isSent ? LuArrowUpRight : LuArrowDownLeft;
	const name = session ? (
		<FleetSessionLink workspaceId={session.id}>
			<button
				type="button"
				className="min-w-0 cursor-pointer truncate rounded-sm font-semibold outline-none hover:underline focus-visible:ring-1 focus-visible:ring-ring"
				onClick={() => void navigateToWorkspace(session.id, navigate)}
			>
				{face && <span className="mr-0.5">{face}</span>}
				{face ? ` ${rest}` : rest}
			</button>
		</FleetSessionLink>
	) : (
		<span className="font-semibold">
			<Trans>A closed session</Trans>
		</span>
	);
	return (
		<section
			className="my-2 space-y-1.5 rounded-xl border border-border bg-muted/40 px-3 py-2.5"
			data-find-skip=""
			data-link-card={card.sessionId}
		>
			<div className="flex items-center justify-between gap-3">
				<span className="flex min-w-0 items-center gap-1.5">
					<Arrow aria-hidden="true" className="size-4 shrink-0" />
					{isSent ? <Trans>Told {name}</Trans> : name}
				</span>
				<time
					className="shrink-0 text-muted-foreground text-xs tabular-nums"
					dateTime={new Date(card.at).toISOString()}
					title={formatDateTime(card.at)}
				>
					{formatDateTime(card.at, isToday ? CLOCK : DAY_AND_CLOCK)}
				</time>
			</div>
			{hiddenCount > 0 && (
				<button
					type="button"
					className="cursor-pointer text-muted-foreground text-xs hover:text-foreground"
					onClick={() => setShowsAll(true)}
				>
					<Trans>+{hiddenCount} earlier</Trans>
				</button>
			)}
			{lines.map((line) => (
				<LinkCardLine
					key={`${line.kind}:${line.at}:${line.text}`}
					line={line}
					isOnlySent={isSent}
				/>
			))}
		</section>
	);
}
