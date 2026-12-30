import { keptChats } from "../keptChats";
import { readTerminalChat } from "../readTerminalChat";
import { createChatsAhead } from "./createChatsAhead";

export const chatsAhead = createChatsAhead({
	kept: keptChats,
	read: (place, before) => readTerminalChat(place, before, "newer"),
});
