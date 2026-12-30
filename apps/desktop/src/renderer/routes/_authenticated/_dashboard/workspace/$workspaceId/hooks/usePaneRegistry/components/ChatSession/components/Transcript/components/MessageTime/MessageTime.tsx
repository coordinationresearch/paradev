import { TimeAgo } from "renderer/components/TimeAgo";

export function MessageTime({ atMs }: { atMs: number }) {
	return <TimeAgo at={atMs} className="text-[11px] tabular-nums" />;
}
