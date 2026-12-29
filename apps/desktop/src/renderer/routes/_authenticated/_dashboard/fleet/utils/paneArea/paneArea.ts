/** The part of the workspace's page an element is in: its center or its right pane. */
export const paneArea = (element: Element | null): string | null =>
	element?.closest("[data-pane-area]")?.getAttribute("data-pane-area") ?? null;
