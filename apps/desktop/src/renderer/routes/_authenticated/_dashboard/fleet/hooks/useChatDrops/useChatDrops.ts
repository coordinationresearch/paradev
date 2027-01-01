import { type DragEvent, useEffect, useMemo, useRef, useState } from "react";

/** No `dragleave` comes when what the user held it over is gone. A held file sends `dragover` at least every 550 ms. */
const DRAG_GONE_MS = 1000;

const keep = (event: DragEvent) => {
	event.preventDefault();
	event.stopPropagation();
};

/**
 * For the pane, not the chat in it: Drafts and cards are drawn in the chat by
 * the pane, so React brings what lands on them here and never to the chat.
 */
export function useChatDrops() {
	const [isDropping, setIsDropping] = useState(false);
	const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
	useEffect(() => () => clearTimeout(timer.current), []);

	const chatDrops = useMemo(() => {
		const end = () => {
			clearTimeout(timer.current);
			setIsDropping(false);
		};
		return {
			onDragEnter: keep,
			onDragOver: (event: DragEvent) => {
				keep(event);
				if (!event.dataTransfer.types.includes("Files")) return;
				clearTimeout(timer.current);
				timer.current = setTimeout(end, DRAG_GONE_MS);
				setIsDropping(true);
			},
			onDragLeave: (event: DragEvent) => {
				keep(event);
				if (!event.currentTarget.contains(event.relatedTarget as Node | null))
					end();
			},
			onDrop: (event: DragEvent<HTMLElement>) => {
				keep(event);
				end();
				const form = event.currentTarget.querySelector(
					"[data-theme-surface='chat'] form",
				);
				// The box took what landed on it.
				if (!form || form.contains(event.target as Node)) return;
				const { dataTransfer } = event;
				form.dispatchEvent(new window.DragEvent("drop", { dataTransfer }));
			},
		};
	}, []);
	return { isDropping, chatDrops };
}
