import { toast } from "@superset/ui/sonner";

/** Files go straight to the other Mac, so none can wait for it. */
export function notConnectedToast(hostName: string | null | undefined): void {
	toast.error("Not added", {
		id: "fleet-not-connected",
		description: `This terminal isn't connected to ${hostName ?? "its Mac"}.`,
	});
}
