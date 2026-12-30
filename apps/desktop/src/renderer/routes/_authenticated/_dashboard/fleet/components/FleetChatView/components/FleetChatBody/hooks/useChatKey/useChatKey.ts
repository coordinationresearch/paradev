import { useState } from "react";

/**
 * Names the chat on screen. Another file is another chat, but one that began
 * with the user's message here is still the same chat when its file comes.
 */
export function useChatKey(file: string | undefined): number {
	const [shown, setShown] = useState({ file, key: 0 });
	if (file === shown.file) return shown.key;
	const key = shown.file === undefined ? shown.key : shown.key + 1;
	setShown({ file, key });
	return key;
}
