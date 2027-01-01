import { useLingui } from "@lingui/react/macro";

/** A red dot on the tab of the page the agent's last reply asks the user about. */
export function FleetPageWaitingDot() {
	const { t } = useLingui();
	return (
		<span
			role="img"
			aria-label={t({ message: "Needs you" })}
			className="size-1.5 rounded-full bg-red-500"
		/>
	);
}
