import { Trans } from "@lingui/react/macro";
import { useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { LuArrowDownLeft, LuArrowUpRight } from "react-icons/lu";
import { TimeAgo } from "renderer/components/TimeAgo";
import { navigateToWorkspace } from "renderer/routes/_authenticated/_dashboard/utils/workspace-navigation";
import { useHostWorkspacesSelector } from "renderer/routes/_authenticated/providers/HostWorkspacesProvider";
import { readName } from "../../../../../../utils/queue";
import { splitFace } from "../../../../../../utils/sessionHead";
import type { LinkCard as Card } from "../../../../../../utils/sessionLinks";
import { FleetSessionLink } from "../../../../../FleetSessionLink";
import { FleetSessionProjectIcon } from "../../../../../FleetSessionProjectIcon";
import { ChatCard } from "../ChatCard";
import { LinkCardLine } from "./components/LinkCardLine";

/** More than this many at once, and the first ones wait behind a button. */
const SHOWN = 3;

/** What this session and another one said to each other, where it happened. */
export function LinkCard({ card }: { card: Card }) {
	const navigate = useNavigate();
	const [showsAll, setShowsAll] = useState(false);
	const session = useHostWorkspacesSelector(({ findWorkspace }) =>
		findWorkspace(card.sessionId),
	);
	const isSent = card.lines.every(({ kind }) => kind === "out");
	const lines = showsAll ? card.lines : card.lines.slice(-SHOWN);
	const hiddenCount = card.lines.length - lines.length;
	const { face, rest } = splitFace(session ? readName(session.name).title : "");
	const Arrow = isSent ? LuArrowUpRight : LuArrowDownLeft;
	const name = session ? (
		<FleetSessionLink workspaceId={session.id}>
			<button
				type="button"
				className="min-w-0 cursor-pointer truncate rounded-sm outline-none hover:underline focus-visible:ring-1 focus-visible:ring-ring"
				onClick={() => void navigateToWorkspace(session.id, navigate)}
			>
				<FleetSessionProjectIcon
					workspaceId={session.id}
					className="mr-1.5 inline-block size-3.5 align-[-0.15em]"
				/>
				{face && <span className="mr-0.5">{face}</span>}
				{face ? ` ${rest}` : rest}
			</button>
		</FleetSessionLink>
	) : (
		<Trans>A closed session</Trans>
	);
	return (
		<ChatCard
			className="my-2"
			data-find-skip=""
			data-link-card={card.sessionId}
			heading={
				<>
					<Arrow aria-hidden="true" className="size-3.5 shrink-0" />
					{isSent ? <Trans>Told {name}</Trans> : name}
				</>
			}
			time={<TimeAgo at={card.at} />}
		>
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
		</ChatCard>
	);
}
