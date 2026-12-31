export {
	resolveTabTitle,
	useTabTitle,
	Workspace,
} from "./components/Workspace";
export { TabVisibilityContext, useIsTabVisible } from "./hooks/useIsTabVisible";
export { usePaneAppearance } from "./hooks/usePaneAppearance";
export {
	PaneAreaFocusedContext,
	usePaneAreaFocused,
} from "./hooks/usePaneAreaFocused";
export { usePaneFocus } from "./hooks/usePaneFocus";
export { useIsHeaderInTabBar } from "./hooks/usePaneTabBarHeader";
export type {
	ContextMenuActionConfig,
	PaneActionConfig,
	PaneAppearance,
	PaneContext,
	PaneDefinition,
	PaneRegistry,
	PaneTitleSource,
	RendererContext,
	TabBarStyle,
	TabClick,
	TabContext,
	WorkspaceInteractionState,
	WorkspaceProps,
} from "./types";
