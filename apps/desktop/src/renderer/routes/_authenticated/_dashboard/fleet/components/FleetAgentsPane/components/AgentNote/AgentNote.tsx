import type { ReactNode } from "react";

export function AgentNote({
	children,
	action,
}: {
	children: ReactNode;
	action?: ReactNode;
}) {
	return (
		<div className="flex min-h-0 flex-1 flex-col items-center justify-center gap-3 px-6 text-center text-muted-foreground text-xs">
			<p className="max-w-64 text-balance">{children}</p>
			{action}
		</div>
	);
}
