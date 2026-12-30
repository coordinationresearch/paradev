import { type ReactNode, useRef } from "react";
import { useDashboardSidebarDnd } from "renderer/routes/_authenticated/_dashboard/components/DashboardSidebar/hooks/useSidebarDnd";
import { useGlide } from "./hooks/useGlide";

/**
 * The sidebar's list, whose rows and headings glide when one moves, as the app's
 * chats do. Mount it right inside the scroller.
 */
export function FleetGlideList({ children }: { children: ReactNode }) {
	const list = useRef<HTMLDivElement>(null);
	useGlide(list, useDashboardSidebarDnd().activeId !== null);
	return (
		<div ref={list} className="group/glide relative">
			{children}
		</div>
	);
}
