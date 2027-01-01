import { afterEach, describe, expect, test } from "bun:test";
import type { TRPCLink } from "@trpc/client";
import type { AppRouter } from "lib/trpc/routers";

(
	globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

const { toast } = await import("@superset/ui/sonner");
const { QueryClient } = await import("@tanstack/react-query");
const { observable } = await import("@trpc/server/observable");
const { act, cleanup, render, screen, waitFor } = await import(
	"@testing-library/react"
);
const { electronTrpc } = await import("renderer/lib/electron-trpc");
const { ThemedToaster } = await import("./ThemedToaster");

function renderToaster() {
	let tell: (isInFront: boolean) => void = () => {};
	const link: TRPCLink<AppRouter> = () => (call) =>
		observable((observer) => {
			if (call.op.path !== "window.onFleetFront") return;
			tell = (isInFront) => observer.next({ result: { data: isInFront } });
		});
	const view = render(
		<electronTrpc.Provider
			client={electronTrpc.createClient({ links: [link] })}
			queryClient={new QueryClient()}
		>
			<ThemedToaster />
		</electronTrpc.Provider>,
	);
	return {
		...view,
		setInFront: (isInFront: boolean) => act(() => tell(isInFront)),
	};
}

const isShown = (words: string) => screen.queryByText(words) !== null;

afterEach(() => {
	toast.dismiss();
	cleanup();
});

describe("ThemedToaster", () => {
	test("mounts as a body-level layer so a native browser view gives way to toasts", () => {
		const { container } = renderToaster();

		const toaster = document.querySelector(
			'section[aria-label^="Notifications"]',
		);
		expect(toaster?.parentElement).toBe(document.body);
		expect(container.contains(toaster)).toBe(false);
	});

	test("an error waits for the window to be in front, other toasts do not", async () => {
		const { setInFront } = renderToaster();
		setInFront(false);
		act(() => {
			toast.error("Could not push", { duration: 20 });
			toast.success("Branch name copied", { duration: 20 });
		});
		await screen.findByText("Could not push");
		await waitFor(() => expect(isShown("Branch name copied")).toBe(false));
		expect(isShown("Could not push")).toBe(true);

		setInFront(true);
		await waitFor(() => expect(isShown("Could not push")).toBe(false));
	});
});
