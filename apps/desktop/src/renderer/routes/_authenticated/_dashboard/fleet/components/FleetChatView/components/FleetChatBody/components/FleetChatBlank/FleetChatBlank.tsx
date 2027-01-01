import { Trans } from "@lingui/react/macro";
import { Button } from "@superset/ui/button";
import {
	Empty,
	EmptyContent,
	EmptyHeader,
	EmptyMedia,
	EmptyTitle,
} from "@superset/ui/empty";
import { AnimatePresence, MotionConfig, motion } from "framer-motion";
import { LuMessageCircle, LuRefreshCw, LuTriangleAlert } from "react-icons/lu";
import type { ChatRead } from "../../../../../../hooks/useTerminalChat";
import { FleetChatBones } from "./components/FleetChatBones";

/** A read this fast shows no bones, so they never flash. */
const BONES_WAIT_S = 0.4;
const BONES_IN = { delay: BONES_WAIT_S, duration: 0.5 };
const NOTICE_IN = { duration: 0.22 };
const OUT = { duration: 0.18, ease: [0.4, 0, 1, 1] as const };

/** What stands in the chat's place until it has messages. */
export function FleetChatBlank({
	read,
	onShowTerminal,
}: {
	/** `ready` shows nothing. */
	read: ChatRead;
	onShowTerminal: () => void;
}) {
	return (
		<MotionConfig reducedMotion="user">
			<AnimatePresence>
				{read !== "ready" && (
					<motion.div
						key={read}
						role="status"
						className="pointer-events-none absolute inset-0"
						initial={{ opacity: 0 }}
						animate={{
							opacity: 1,
							transition: read === "loading" ? BONES_IN : NOTICE_IN,
						}}
						exit={{ opacity: 0, transition: OUT }}
					>
						{read === "loading" ? (
							<>
								<span className="sr-only">
									<Trans>Loading chat</Trans>
								</span>
								<FleetChatBones />
							</>
						) : (
							<Empty className="h-full gap-4 border-0 pb-[calc(var(--chat-box,0px)+1rem)] md:p-6 md:pb-[calc(var(--chat-box,0px)+1rem)]">
								<EmptyHeader>
									<EmptyMedia
										variant="icon"
										className={
											read === "failed" ? "text-destructive" : undefined
										}
									>
										{read === "empty" && <LuMessageCircle />}
										{read === "too-old" && <LuRefreshCw />}
										{read === "failed" && <LuTriangleAlert />}
									</EmptyMedia>
									<EmptyTitle className="text-sm tracking-normal">
										{read === "empty" && <Trans>No messages yet</Trans>}
										{read === "too-old" && (
											<Trans>
												Update Paradev on this session's Mac to see its chat.
											</Trans>
										)}
										{read === "failed" && (
											<Trans>Couldn't read this session. Trying again.</Trans>
										)}
									</EmptyTitle>
								</EmptyHeader>
								{read !== "empty" && (
									<EmptyContent className="pointer-events-auto w-auto">
										<Button
											size="sm"
											variant="secondary"
											onClick={onShowTerminal}
										>
											<Trans>Open Terminal</Trans>
										</Button>
									</EmptyContent>
								)}
							</Empty>
						)}
					</motion.div>
				)}
			</AnimatePresence>
		</MotionConfig>
	);
}
