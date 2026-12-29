import { expect, test } from "bun:test";
import { splitFolderEmoji } from ".";

test.each([
	["✋ quick", "✋", "quick"],
	["🛠️ tools", "🛠️", "tools"],
	["👩🏽‍💻 pairing", "👩🏽‍💻", "pairing"],
	["🚀Release notes", "🚀", "Release notes"],
	["🇺🇸 taxes", "🇺🇸", "taxes"],
	["automation", undefined, "automation"],
	["3 later", undefined, "3 later"],
])("only the emoji of %p goes in the icon's place", (name, emoji, title) => {
	expect(splitFolderEmoji(name)).toEqual({ emoji, title });
});
