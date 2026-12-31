import type { Tab } from "@superset/panes";
import type { CSSProperties } from "react";
import { isSetupTab } from "../frontTab";

/** The face and the name under it, from the top of the chat. */
export const SESSION_HEAD_HEIGHT = 85;
/** Narrower than this, the face would meet the pills at the bar's two ends. */
export const SESSION_HEAD_MIN_WIDTH = 520;

const UNDER_HEAD =
	"linear-gradient(to bottom, rgb(0 0 0 / 0.12), rgb(0 0 0 / 0.2) 30px, rgb(0 0 0 / 0.4) 62px, rgb(0 0 0 / 0.7) 88px, #000 112px)";
/** The message box is narrower than the chat's text, which would show in full on both sides of it. */
const UNDER_BOX =
	"linear-gradient(to top, rgb(0 0 0 / 0.12), rgb(0 0 0 / 0.35) var(--chat-box), #000 calc(var(--chat-box) + 20px))";
/** The linked sessions leave gaps between them, where a line of the chat would show cut off. */
const UNDER_LINKS =
	"linear-gradient(to top, rgb(0 0 0 / 0.12) calc(var(--chat-box) - var(--chat-over)), transparent calc(var(--chat-box) - var(--chat-over)), transparent var(--chat-box), #000 calc(var(--chat-box) + 28px))";

/** Where the chat's first line starts, and how its text fades under the head and the message box, all the way only behind linked sessions. */
export function chatEdgeStyle(
	hasHead: boolean,
	hasLinks = false,
): CSSProperties {
	const under = hasLinks ? UNDER_LINKS : UNDER_BOX;
	if (!hasHead) return { "--chat-top-mask": under } as CSSProperties;
	return {
		"--chat-top-inset": "96px",
		"--chat-top-mask": `${UNDER_HEAD}, ${under}`,
	} as CSSProperties;
}

const EMOJI = /^(?:\p{Extended_Pictographic}|\p{Regional_Indicator})/u;
const letters = new Intl.Segmenter(undefined, { granularity: "grapheme" });

/** Whole, even when it is made of several characters. */
export function firstLetter(text: string): string {
	const [first] = letters.segment(text);
	return first?.segment ?? "";
}

/** The emoji a session's own name starts with, and the rest of the name. */
export function splitFace(own: string): { face: string | null; rest: string } {
	if (!EMOJI.test(own)) return { face: null, rest: own };
	const face = firstLetter(own);
	return { face, rest: own.slice(face.length).trim() };
}

/** The pane that is all there is in this area but for a setup tab behind it, or null. */
export function lonePaneId(
	{
		tabs,
		activeTabId,
	}: { tabs: readonly Tab<unknown>[]; activeTabId: string | null },
	setupTab: string,
): string | null {
	const isBehind = (tab: Tab<unknown>) =>
		tab.id !== activeTabId &&
		tab.layout.type === "pane" &&
		isSetupTab(tab, setupTab);
	const [tab, ...others] =
		tabs.length > 1 ? tabs.filter((each) => !isBehind(each)) : tabs;
	if (!tab || others.length > 0) return null;
	return tab.layout.type === "pane" ? tab.layout.paneId : null;
}
