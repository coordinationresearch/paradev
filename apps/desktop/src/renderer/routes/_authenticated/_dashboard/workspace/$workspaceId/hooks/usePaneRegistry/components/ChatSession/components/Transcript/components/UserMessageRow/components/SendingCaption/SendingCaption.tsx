import { Trans } from "@lingui/react/macro";

/** Fades in late, so a send that lands at once never flashes it. */
export function SendingCaption() {
	return (
		<span className="animate-block-fade text-muted-foreground text-xs [animation-delay:800ms] motion-reduce:animate-none">
			<Trans>Sending</Trans>
		</span>
	);
}
