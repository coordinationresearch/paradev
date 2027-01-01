import { cn } from "@superset/ui/utils";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import type { ReactNode } from "react";

interface DashboardSidebarCollapsibleProps {
	isCollapsed: boolean;
	className?: string;
	children: ReactNode;
}

/** The one collapse animation of the sidebar: sections, projects and the icon rail. */
export function DashboardSidebarCollapsible({
	isCollapsed,
	className,
	children,
}: DashboardSidebarCollapsibleProps) {
	const reducedMotion = useReducedMotion();
	return (
		<AnimatePresence initial={false}>
			{!isCollapsed && (
				<motion.div
					initial={{ height: 0, opacity: 0 }}
					animate={{ height: "auto", opacity: 1 }}
					exit={{ height: 0, opacity: 0 }}
					transition={{ duration: reducedMotion ? 0 : 0.15, ease: "easeOut" }}
					className={cn(
						"overflow-hidden",
						// Fleet: only fully open, when its height is auto, so one that folds still clips.
						"group-data-fleet-gliding/glide:[&[style*='height:_auto']]:overflow-visible",
						className,
					)}
				>
					{children}
				</motion.div>
			)}
		</AnimatePresence>
	);
}
