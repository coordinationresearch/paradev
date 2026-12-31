import { keptChats } from "../keptChats";
import { readTerminalChat } from "../readTerminalChat";
import { createPaneReads } from "./createPaneReads";

export const paneReads = createPaneReads({
	kept: keptChats,
	read: readTerminalChat,
});
