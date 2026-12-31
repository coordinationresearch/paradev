import type { DragEvent } from "react";

const keep = (event: DragEvent) => {
	event.preventDefault();
	event.stopPropagation();
};

/**
 * For the pane, not the chat in it: Drafts and cards are drawn in the chat by
 * the pane, so React brings what lands on them here and never to the chat.
 */
export const chatDrops = {
	onDragEnter: keep,
	onDragOver: keep,
	onDragLeave: keep,
	onDrop: (event: DragEvent<HTMLElement>) => {
		keep(event);
		const form = event.currentTarget.querySelector(
			"[data-theme-surface='chat'] form",
		);
		// The box took what landed on it.
		if (!form || form.contains(event.target as Node)) return;
		const { dataTransfer } = event;
		form.dispatchEvent(new window.DragEvent("drop", { dataTransfer }));
	},
};
