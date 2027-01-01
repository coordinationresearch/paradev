import { useLingui } from "@lingui/react/macro";
import { Button } from "@superset/ui/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@superset/ui/tooltip";
import { Undo2 } from "lucide-react";

interface PreviousVersionButtonProps {
	version: number;
	onBack: () => void;
}

/** Beside a page's title once a newer version took this one's place by itself. */
export function PreviousVersionButton({
	version,
	onBack,
}: PreviousVersionButtonProps) {
	const { t } = useLingui();
	const label = t({ message: `Back to version ${version}` });
	return (
		<Tooltip delayDuration={500}>
			<TooltipTrigger asChild>
				<Button
					size="xs"
					variant="ghost"
					aria-label={label}
					onClick={onBack}
					className="size-5 shrink-0 p-0 text-muted-foreground"
				>
					<Undo2 className="size-3" />
				</Button>
			</TooltipTrigger>
			<TooltipContent side="bottom">{label}</TooltipContent>
		</Tooltip>
	);
}
