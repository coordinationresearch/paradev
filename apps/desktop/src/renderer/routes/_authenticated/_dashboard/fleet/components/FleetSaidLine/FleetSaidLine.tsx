import type { MessageSnippet } from "main/lib/fleet-messages/find-messages";

/** Under a palette row: the message or the former name that has the typed words. */
export function FleetSaidLine({ said }: { said: MessageSnippet }) {
	return (
		<span className="block basis-full truncate pl-[26px] text-[11.5px] text-muted-foreground">
			<span className="text-muted-foreground/70">
				{said.isFormerName ? "Was " : said.fromUser ? "You: " : "Agent: "}
			</span>
			{said.before}
			<span className="font-semibold text-foreground">{said.match}</span>
			{said.after}
		</span>
	);
}
