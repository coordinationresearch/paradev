import { cn } from "@superset/ui/utils";
import { mergeAttributes, Node } from "@tiptap/core";
import {
	type NodeViewProps,
	NodeViewWrapper,
	ReactNodeViewRenderer,
} from "@tiptap/react";

import { sessionMentionText } from "../../utils/sessionMention";

export const FLEET_NAME_NODE = "fleet-name";

type Attrs = NodeViewProps["node"]["attrs"];

/** A session's name starts with its own emoji, so it takes no "@". */
const fleetNameLabel = ({ name, href }: Attrs) =>
	href ? String(name) : `@${name ?? ""}`;

/** What the agent gets. */
export const fleetNameText = ({ name, href }: Attrs) =>
	href ? sessionMentionText({ name, href }) : `@${name}`;

function FleetNameChip({ node, selected }: NodeViewProps) {
	return (
		<NodeViewWrapper as="span" className="inline">
			<span
				contentEditable={false}
				className={cn(
					"select-none rounded-sm bg-foreground/10 px-1 font-medium",
					selected && "bg-foreground/20",
				)}
			>
				{fleetNameLabel(node.attrs)}
			</span>
		</NodeViewWrapper>
	);
}

/** A session, project, Mac, model or person picked with "@". */
export const FleetNameNode = Node.create({
	name: FLEET_NAME_NODE,
	group: "inline",
	inline: true,
	atom: true,
	selectable: true,
	draggable: false,

	addAttributes() {
		return {
			name: {
				default: null,
				parseHTML: (element) => element.getAttribute("data-name"),
				renderHTML: (attrs) => ({ "data-name": attrs.name }),
			},
			href: {
				default: null,
				parseHTML: (element) => element.getAttribute("data-href"),
				renderHTML: (attrs) => (attrs.href ? { "data-href": attrs.href } : {}),
			},
		};
	},

	parseHTML() {
		return [{ tag: `span[data-type="${FLEET_NAME_NODE}"]` }];
	},

	renderHTML({ HTMLAttributes }) {
		return [
			"span",
			mergeAttributes({ "data-type": FLEET_NAME_NODE }, HTMLAttributes),
		];
	},

	renderText({ node }) {
		return fleetNameText(node.attrs);
	},

	addNodeView() {
		return ReactNodeViewRenderer(FleetNameChip);
	},
});
