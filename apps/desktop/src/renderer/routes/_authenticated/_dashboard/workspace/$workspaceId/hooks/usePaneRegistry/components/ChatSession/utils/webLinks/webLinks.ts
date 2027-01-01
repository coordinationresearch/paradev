import { parseSlackLink } from "@superset/shared/slack-links";
import { env } from "renderer/env.renderer";
import { parseGithubWorkItemUrl } from "../githubWorkItem";
import { parseSupersetAppLink } from "../supersetAppLink";

const WEB_ADDRESS = /https?:\/\/[^\s<>"`]+/i;
/** Marks that end a sentence, not the address before them. */
const TRAILING = /[.,;:!?]+$/;
const CLOSERS = [
	["(", ")"],
	["[", "]"],
] as const;
/** Marks that end an address only when the same one is before it, since an address can end in them. */
const WRAPPERS = new Set(["'", "*", "_"]);

function trimmedAddress(raw: string, before = ""): string {
	let url = raw.replace(TRAILING, "");
	while (WRAPPERS.has(before) && url.endsWith(before)) {
		url = url.slice(0, -1).replace(TRAILING, "");
	}
	for (const [open, close] of CLOSERS) {
		while (
			url.endsWith(close) &&
			url.split(close).length > url.split(open).length
		) {
			url = url.slice(0, -1).replace(TRAILING, "");
		}
	}
	return url;
}

/**
 * Whether a link's preview card says more than the chat already does. Pages,
 * sessions, pull requests and Slack messages have cards or labels of their own.
 */
export function hasWebCard(href: string): boolean {
	let url: URL;
	try {
		url = new URL(href);
	} catch {
		return false;
	}
	return (
		/^https?:$/.test(url.protocol) &&
		!url.username &&
		!url.password &&
		url.hostname.includes(".") &&
		!parseSupersetAppLink(href, env.NEXT_PUBLIC_WEB_URL) &&
		!parseGithubWorkItemUrl(href) &&
		!parseSlackLink(href)
	);
}

/** The first web address in a message, and whether the message says nothing else. */
export function firstWebLink(
	text: string,
): { url: string; isWhole: boolean } | null {
	const match = WEB_ADDRESS.exec(text);
	if (!match) return null;
	const url = trimmedAddress(match[0], text[match.index - 1]);
	if (!hasWebCard(url)) return null;
	return { url, isWhole: text.trim() === url };
}

const BULLET = /^(?:[-*+•]|\d+[.)])\s+/;
const MARKDOWN_LINK = /^\[[^\]\n]+\]\((https?:\/\/[^\s]+)\)$/i;
const AUTOLINK = /^<(https?:\/\/[^\s<>]+)>$/i;

/** The web address a line is and nothing else, but for its bullet and a closing mark. */
export function loneWebLink(line: string): string | null {
	const words = line
		.trim()
		.replace(BULLET, "")
		.replace(/[.,;:!?]+$/, "");
	const named = (MARKDOWN_LINK.exec(words) ?? AUTOLINK.exec(words))?.[1];
	if (named) return hasWebCard(named) ? named : null;
	if (WEB_ADDRESS.exec(words)?.[0] !== words) return null;
	return trimmedAddress(words) === words && hasWebCard(words) ? words : null;
}
