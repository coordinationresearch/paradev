import { Trans, useLingui } from "@lingui/react/macro";
import { formatPercent } from "@superset/i18n/format";
import type { AgentChange } from "@superset/shared/fleet-agent-terminal";
import { SpinningIcon } from "@superset/ui/atoms/SpinningIcon";
import { Button } from "@superset/ui/button";
import { MENU_ROW_CLASS } from "@superset/ui/lib/menu";
import { cn } from "@superset/ui/utils";
import { type ReactNode, useState } from "react";
import type { IconType } from "react-icons";
import {
	LuCheck,
	LuEye,
	LuHand,
	LuListChecks,
	LuLoaderCircle,
	LuPencil,
	LuShieldCheck,
	LuShieldOff,
} from "react-icons/lu";
import type { UsageQuotaWindow } from "renderer/hooks/host-service/useHostUsageQuota";
import { useNow } from "renderer/hooks/useNow";
import { contextWindow } from "renderer/routes/_authenticated/_dashboard/workspace/$workspaceId/hooks/usePaneRegistry/components/ChatSession/components/Composer/utils/contextWindow";
import {
	formatResetIn,
	formatResetLabel,
} from "renderer/utils/usage/formatResetIn";
import {
	QUOTA_METER_FILL_CLASS,
	quotaMeterTone,
} from "renderer/utils/usage/quotaMeterTone";
import type { ShownSettings } from "../../../../hooks/useShownSettings";
import {
	choicesWith,
	isModel,
	type ModelChoice,
	modelName,
	PERMISSIONS,
} from "../../../../utils/agentSettings";

const DEFAULT_EFFORT = "high";
/** What the agent's own files call a level the menu has under another name. */
const sameEffort = (a: string | null, b: string) => a?.toLowerCase() === b;

function Changing({ className }: { className: string }) {
	return (
		<SpinningIcon
			icon={LuLoaderCircle}
			className={cn("animate-spin text-muted-foreground", className)}
		/>
	);
}

function Row({
	isOn,
	isChanging,
	isDisabled,
	isDim,
	onClick,
	children,
}: {
	isOn: boolean;
	/** The agent is taking this one. */
	isChanging: boolean;
	isDisabled: boolean;
	isDim: boolean;
	onClick: () => void;
	children: ReactNode;
}) {
	return (
		<button
			type="button"
			aria-pressed={isOn}
			// A disabled button would lose the keyboard to the chat's box, which closes the menu.
			aria-disabled={isDisabled}
			onClick={() => !isDisabled && onClick()}
			// The pointer carries the keyboard, as in a dropdown, so one row is lit.
			onPointerMove={(event) =>
				event.currentTarget.focus({ preventScroll: true })
			}
			onPointerLeave={(event) =>
				event.currentTarget
					.closest<HTMLElement>("[data-menu-panel]")
					?.focus({ preventScroll: true })
			}
			className={cn(
				MENU_ROW_CLASS,
				"flex w-full items-center text-left outline-none focus:bg-accent focus-visible:ring-2 focus-visible:ring-(--chat-agent) focus-visible:ring-inset aria-disabled:pointer-events-none",
				isDim && !isOn && "opacity-50",
			)}
		>
			<span className="min-w-0 flex-1 truncate">{children}</span>
			{isOn &&
				(isChanging ? (
					<Changing className="size-3.5" />
				) : (
					<LuCheck className="size-3.5 shrink-0" />
				))}
		</button>
	);
}

function Meter({
	label,
	value,
	title,
	percent,
	fillClassName,
}: {
	label: ReactNode;
	value: ReactNode;
	title?: string;
	percent: number;
	fillClassName: string;
}) {
	return (
		<div className="flex flex-col gap-1" title={title}>
			<div className="flex items-baseline justify-between gap-3 text-xs">
				<span className="truncate">{label}</span>
				<span className="shrink-0 text-muted-foreground tabular-nums">
					{value}
				</span>
			</div>
			<div className="h-1 overflow-hidden rounded-full bg-foreground/10">
				<div
					className={cn("h-full rounded-full", fillClassName)}
					style={{ width: `${Math.min(100, Math.max(percent, 1))}%` }}
				/>
			</div>
		</div>
	);
}

function Heading({ children }: { children: ReactNode }) {
	return (
		<div className="px-2 py-1 text-[11px] text-muted-foreground">
			{children}
		</div>
	);
}

/** The agent's settings, and how much of its context and of the user's plan it used. */
export function AgentMenuPanel({
	agentId,
	settings,
	isAsking,
	isWorking,
	changing,
	limits,
	isReadingLimits,
	limitsNote,
	onChange,
	onCompact,
}: {
	agentId: "claude" | "codex";
	/** Null until they are read. */
	settings: ShownSettings | null;
	isAsking: boolean;
	isWorking: boolean;
	changing: AgentChange | null;
	limits: readonly UsageQuotaWindow[];
	isReadingLimits: boolean;
	/** Why there are no limits to show. */
	limitsNote: string | null;
	onChange: (change: AgentChange, model?: string) => void;
	onCompact: () => void;
}) {
	const { t } = useLingui();
	const now = useNow(60_000);
	const [hovered, setHovered] = useState<string | null>(null);
	const running = settings?.model ?? null;
	const choices = choicesWith(agentId, running);
	const current =
		running === null
			? undefined
			: choices.find((choice) => isModel(choice, running));
	const isDim = settings === null || isAsking;
	const isLocked = isDim || changing !== null;

	const permissions: Record<
		string,
		{ icon: IconType; name: string; says: string }
	> =
		agentId === "claude"
			? {
					plan: {
						icon: LuListChecks,
						name: t({ message: "Plan" }),
						says: t({ message: "Plans first and changes nothing." }),
					},
					default: {
						icon: LuHand,
						name: t({ message: "Ask first" }),
						says: t({ message: "Asks before edits and commands." }),
					},
					acceptEdits: {
						icon: LuPencil,
						name: t({ message: "Accept edits" }),
						says: t({ message: "Edits files and asks before commands." }),
					},
					auto: {
						icon: LuShieldCheck,
						name: t({ message: "Auto" }),
						says: t({ message: "Asks only for what looks risky." }),
					},
					bypassPermissions: {
						icon: LuShieldOff,
						name: t({ message: "Bypass" }),
						says: t({ message: "Never asks." }),
					},
				}
			: {
					read: {
						icon: LuEye,
						name: t({ message: "Read only" }),
						says: t({ message: "Asks before edits and the internet." }),
					},
					ask: {
						icon: LuHand,
						name: t({ message: "Ask first" }),
						says: t({
							message: "Works in this folder and asks for the rest.",
						}),
					},
					auto: {
						icon: LuShieldCheck,
						name: t({ message: "Auto" }),
						says: t({ message: "Asks only for what looks risky." }),
					},
					full: {
						icon: LuShieldOff,
						name: t({ message: "Full access" }),
						says: t({ message: "Never asks, anywhere on this Mac." }),
					},
				};
	const permission =
		(changing?.kind === "permission" ? changing.id : null) ??
		settings?.permission ??
		null;
	const told = permissions[hovered ?? permission ?? ""];

	const pickModel = (choice: ModelChoice, effort: string) => {
		if (choice === current && sameEffort(settings?.effort ?? null, effort)) {
			return;
		}
		onChange({ kind: "model", name: choice.name, effort }, choice.id);
	};
	const effort =
		changing?.kind === "model" ? changing.effort : (settings?.effort ?? null);
	const modelPicked = changing?.kind === "model" ? changing.name : null;
	const isModelChanging = modelPicked !== null && modelPicked !== current?.name;

	const context =
		settings?.contextUsed != null && settings.contextSize
			? contextWindow({
					contextUsed: settings.contextUsed,
					contextSize: settings.contextSize,
				})
			: null;
	const { percent, used, size } = context ?? {};

	return (
		<div className="flex flex-col text-foreground" aria-busy={isLocked}>
			<div className="grid grid-cols-[1.35fr_1fr] gap-1 p-1.5">
				<div>
					<Heading>
						<Trans>Model</Trans>
					</Heading>
					<div className="flex flex-col gap-px">
						{choices.map((choice) => {
							const isOn = modelPicked
								? modelPicked === choice.name
								: choice === current;
							return (
								<Row
									key={choice.id}
									isOn={isOn}
									isChanging={isModelChanging}
									isDisabled={isLocked}
									isDim={isDim}
									onClick={() =>
										pickModel(
											choice,
											choice.efforts.find(({ id }) => sameEffort(effort, id))
												?.id ?? DEFAULT_EFFORT,
										)
									}
								>
									{choice === current && running?.startsWith("claude-")
										? modelName(running)
										: choice.name}
								</Row>
							);
						})}
					</div>
				</div>
				<div>
					<Heading>
						<Trans>Thinking</Trans>
					</Heading>
					<div className="flex flex-col gap-px">
						{(current ?? choices[0])?.efforts.map(({ id, label }) => (
							<Row
								key={id}
								isOn={sameEffort(effort, id)}
								isChanging={modelPicked !== null && !isModelChanging}
								isDisabled={isLocked || !current}
								isDim={isDim || !current}
								onClick={() => current && pickModel(current, id)}
							>
								{label}
							</Row>
						))}
					</div>
				</div>
			</div>

			<div className="border-t border-border/80 p-1.5">
				<Heading>
					<Trans>Permissions</Trans>
				</Heading>
				<div className="flex gap-px px-0.5">
					{PERMISSIONS[agentId].map(({ id, row }) => {
						const { icon: Icon, name } = permissions[id] ?? {};
						if (!Icon) return null;
						const isOn = permission === id;
						return (
							<button
								key={id}
								type="button"
								aria-label={name}
								aria-pressed={isOn}
								aria-disabled={isLocked}
								onClick={() =>
									!isLocked &&
									!isOn &&
									onChange({ kind: "permission", id, row })
								}
								onPointerEnter={() => setHovered(id)}
								onPointerLeave={() => setHovered(null)}
								onFocus={() => setHovered(id)}
								onBlur={() => setHovered(null)}
								className={cn(
									"flex h-7 flex-1 items-center justify-center rounded-[12px] text-muted-foreground outline-none transition-colors focus-visible:ring-2 focus-visible:ring-(--chat-agent) focus-visible:ring-inset aria-disabled:pointer-events-none",
									isOn
										? "bg-foreground/[0.12] text-foreground"
										: "hover:bg-accent hover:text-foreground",
									isDim && !isOn && "opacity-50",
								)}
							>
								{isOn && changing?.kind === "permission" ? (
									<Changing className="size-4" />
								) : (
									<Icon className="size-4" />
								)}
							</button>
						);
					})}
				</div>
				<p className="truncate px-2 pt-1.5 pb-0.5 text-xs text-muted-foreground">
					{told ? (
						<>
							<span className="text-foreground">{told.name}</span>
							{" · "}
							{told.says}
						</>
					) : (
						"\u00a0"
					)}
				</p>
			</div>

			<div className="flex flex-col gap-2.5 border-t border-border/80 p-3.5">
				<div className="flex items-center gap-3">
					<div className="min-w-0 flex-1">
						{context ? (
							<Meter
								label={t({ message: "Context" })}
								value={t({ message: `${percent} · ${used} of ${size}` })}
								percent={context.usedPercent}
								fillClassName={
									context.level === "critical"
										? "bg-red-500"
										: context.level === "warning"
											? "bg-amber-500"
											: "bg-primary"
								}
							/>
						) : (
							<Meter
								label={t({ message: "Context" })}
								value={
									settings === null
										? "…"
										: settings.isUnread
											? t({ message: "Unavailable" })
											: t({ message: "Known after the next reply" })
								}
								percent={0}
								fillClassName="invisible"
							/>
						)}
					</div>
					<Button
						type="button"
						size="xs"
						variant="secondary"
						className="bg-foreground/10 hover:bg-foreground/15 focus-visible:ring-2 focus-visible:ring-(--chat-agent) focus-visible:ring-inset"
						disabled={isDim || isWorking || !context}
						aria-disabled={isLocked}
						title={
							isWorking
								? t({ message: "Available when the agent is idle." })
								: t({ message: "Summarizes the chat to free up context." })
						}
						onClick={() => !isLocked && onCompact()}
					>
						<Trans>Compact</Trans>
					</Button>
				</div>
				{limits.map((limit) => {
					const resets = limit.resetsAt && formatResetIn(limit.resetsAt, now);
					const percent = formatPercent(limit.usedPercent / 100, {
						maximumFractionDigits: 0,
					});
					return (
						<Meter
							key={limit.id}
							label={limit.label}
							value={resets ? `${percent} · ↺ ${resets}` : percent}
							title={
								limit.resetsAt
									? formatResetLabel(limit.resetsAt, now)
									: undefined
							}
							percent={limit.usedPercent}
							fillClassName={
								QUOTA_METER_FILL_CLASS[quotaMeterTone(limit.usedPercent)]
							}
						/>
					);
				})}
				{limits.length === 0 &&
					(settings === null || isReadingLimits ? (
						<Meter
							label={t({ message: "Weekly" })}
							value="…"
							percent={0}
							fillClassName="invisible"
						/>
					) : (
						limitsNote && (
							<p className="text-xs text-muted-foreground">{limitsNote}</p>
						)
					))}
			</div>
			<p className="border-t border-border/80 px-3.5 py-2 text-[11px] text-muted-foreground">
				{isAsking ? (
					<Trans>Answer the agent's question to change these.</Trans>
				) : (
					<Trans>Applies to this session only.</Trans>
				)}
			</p>
		</div>
	);
}
