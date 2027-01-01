import { expect, test } from "bun:test";
import {
	FLEET_CHAT_MARK_CLASSNAME,
	FLEET_GLASS_CLASSNAME,
} from "./FleetChatBox";

test("what floats over the chat never blurs what is behind it", () => {
	for (const className of [FLEET_GLASS_CLASSNAME, FLEET_CHAT_MARK_CLASSNAME]) {
		expect(className).not.toContain("backdrop-");
	}
});
