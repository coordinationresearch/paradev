import type { JSONContent } from "@tiptap/core";
import {
	PLUGIN_MENTION_NODE_NAME,
	type PluginMentionOption,
} from "renderer/components/PluginMention";
import { FLEET_NAME_NODE } from "renderer/routes/_authenticated/_dashboard/fleet/components/FleetNameNode";
import {
	type FleetName,
	nameAt,
} from "renderer/routes/_authenticated/_dashboard/fleet/utils/names";
import { splitSessionMentions } from "renderer/routes/_authenticated/_dashboard/fleet/utils/sessionMention";

/**
 * Matches file-mention tokens produced by serializeEditorToText.
 * Handles both @path/without/spaces and @"path with spaces".
 * Requires @ to appear at the start of the string or after whitespace so that
 * strings like "foo@bar.com" or "@decorator" mid-word are not rewritten.
 */
const MENTION_RE = /(?:^|(?<=\s))@(?:"([^"]+)"|(\S+))/g;

const TRAILING_PUNCTUATION = /[.,;:!?)]+$/;

/**
 * Converts a plain-text string (as produced by serializeEditorToText) back
 * into a Tiptap JSONContent document, restoring file-mention atoms wherever
 * an @path token is found. An unquoted token naming one of `plugins` is a
 * plugin mention instead. Fleet: with `names`, only those and session
 * mentions become chips, and any other token stays text.
 */
export function parseTextToEditorContent(
	text: string,
	plugins: readonly PluginMentionOption[] = [],
	names?: readonly FleetName[],
): JSONContent {
	const nodesOf = (line: string): JSONContent[] => {
		const inlineNodes: JSONContent[] = [];
		let lastIndex = 0;
		MENTION_RE.lastIndex = 0;

		let match: RegExpExecArray | null = MENTION_RE.exec(line);
		while (match !== null) {
			const name = names && nameAt(names, line, match.index);
			if (names && !name) {
				match = MENTION_RE.exec(line);
				continue;
			}
			// Text before the mention
			if (match.index > lastIndex) {
				inlineNodes.push({
					type: "text",
					text: line.slice(lastIndex, match.index),
				});
			}
			if (name) {
				inlineNodes.push({ type: FLEET_NAME_NODE, attrs: { name: name.name } });
				lastIndex = match.index + 1 + name.name.length;
				MENTION_RE.lastIndex = lastIndex;
				match = MENTION_RE.exec(line);
				continue;
			}
			// group 1 = quoted path, group 2 = unquoted path or plugin handle
			const quotedPath = match[1];
			const token = quotedPath ?? match[2] ?? "";
			const handle =
				quotedPath === undefined ? token.replace(TRAILING_PUNCTUATION, "") : "";
			const plugin = plugins.find((candidate) => candidate.name === handle);
			if (plugin) {
				inlineNodes.push({
					type: PLUGIN_MENTION_NODE_NAME,
					attrs: { name: plugin.name, label: plugin.displayName },
				});
				const punctuation = token.slice(handle.length);
				if (punctuation) inlineNodes.push({ type: "text", text: punctuation });
			} else {
				inlineNodes.push({
					type: "file-mention",
					attrs: { path: token, fromText: quotedPath === undefined },
				});
			}
			lastIndex = match.index + match[0].length;
			match = MENTION_RE.exec(line);
		}

		// Remaining text after the last mention
		if (lastIndex < line.length) {
			inlineNodes.push({ type: "text", text: line.slice(lastIndex) });
		}

		return inlineNodes;
	};
	const paragraphs = text.split("\n").map((line): JSONContent => {
		if (line === "") return { type: "paragraph" };
		const parts = names ? splitSessionMentions(line) : [line];
		return {
			type: "paragraph",
			content: parts.flatMap((part) =>
				typeof part === "string"
					? nodesOf(part)
					: [{ type: FLEET_NAME_NODE, attrs: part }],
			),
		};
	});

	return { type: "doc", content: paragraphs };
}
