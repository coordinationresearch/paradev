import { expect, test } from "bun:test";
import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { liveWords } from "./liveWords";

const html = (words: ReactNode) => renderToStaticMarkup(liveWords(words));

test("an old stage and time leave the words, and their formatting stays", () => {
	expect(html("✋ the totals ⏳ 2h")).toBe("the totals");
	expect(html(["✋ ", <strong key="b">the totals</strong>, " ⏳ 2h"])).toBe(
		"<strong>the totals</strong>",
	);
	expect(html(<strong>✋ the totals ⏳ 2h</strong>)).toBe("the totals");
});

test("words that carry no stage or time stay as written", () => {
	expect(html("Standup 10:30")).toBe("Standup 10:30");
	expect(html(["the ", <em key="i">totals</em>])).toBe("the <em>totals</em>");
	expect(html(undefined)).toBe("");
});
