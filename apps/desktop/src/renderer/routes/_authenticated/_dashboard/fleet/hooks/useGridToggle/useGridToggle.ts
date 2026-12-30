import { useLocation, useNavigate, useRouter } from "@tanstack/react-router";
import { useCallback } from "react";

/** Opens the grid from any dashboard screen; on the grid, goes back. */
export function useGridToggle(): { isShown: boolean; toggle: () => void } {
	const router = useRouter();
	const navigate = useNavigate();
	const isShown = useLocation({
		select: (location) => location.pathname === "/fleet",
	});
	const toggle = useCallback(() => {
		if (router.state.location.pathname === "/fleet") router.history.back();
		else void navigate({ to: "/fleet" });
	}, [router, navigate]);
	return { isShown, toggle };
}
