import { cn } from "@superset/ui/utils";
import type { ReactNode } from "react";
import { SPRINGS } from "../../../../utils/spring";

/** The app's Send: solid, 24 across, in the color the app gives a message to an agent. */
export const FLEET_SEND_CLASSNAME =
	"size-6 rounded-full border-0 bg-(--chat-agent-fill) p-0 text-white shadow-none transition-[background-color,scale] duration-100 hover:bg-[color-mix(in_srgb,var(--chat-agent-fill)_85%,white)] active:scale-[1.06]";

const TIMING = {
	transitionDuration: `${SPRINGS.panel.ms}ms`,
	transitionTimingFunction: SPRINGS.panel.easing,
};

/** Room for Send that opens when there is something to send, or for `rest` while there isn't. Each grows from its own middle. */
export function FleetSendSlot({
	isOpen,
	children,
	rest,
	hasRest = false,
}: {
	isOpen: boolean;
	children: ReactNode;
	/** What takes Send's place in an empty box. It stays here while it's hidden, to shrink away. */
	rest?: ReactNode;
	hasRest?: boolean;
}) {
	const isRest = hasRest && !isOpen;
	const buttons = [
		{ name: "send", isShown: isOpen, button: children },
		{ name: "rest", isShown: isRest, button: rest },
	];
	return (
		<span
			data-send-slot={isOpen ? "open" : isRest ? "rest" : ""}
			className={cn(
				"flex h-[30px] shrink-0 items-center justify-end transition-[width] motion-reduce:transition-none",
				isOpen || isRest ? "w-[30px]" : "w-0",
			)}
			style={TIMING}
		>
			<span className="mr-[3px] grid shrink-0 *:[grid-area:1/1]">
				{buttons.map(({ name, isShown, button }) => (
					<span
						key={name}
						inert={!isShown}
						className={cn(
							"flex transition-[scale,opacity] motion-reduce:transition-none",
							!isShown && "scale-50 opacity-0",
						)}
						style={TIMING}
					>
						{button}
					</span>
				))}
			</span>
		</span>
	);
}
