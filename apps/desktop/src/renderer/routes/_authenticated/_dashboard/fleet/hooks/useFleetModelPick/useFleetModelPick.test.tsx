import { afterAll, afterEach, expect, mock, test } from "bun:test";
import { GlobalRegistrator } from "@happy-dom/global-registrator";

const alreadyRegistered = GlobalRegistrator.isRegistered;
if (!alreadyRegistered) GlobalRegistrator.register();
const { act, cleanup, renderHook } = await import("@testing-library/react");
const { useState } = await import("react");
const { useFleetModelPick } = await import("./useFleetModelPick");

afterEach(cleanup);
afterAll(async () => {
	if (!alreadyRegistered) await GlobalRegistrator.unregister();
});

const host = (name: string) =>
	["claude", "codex"].map((presetId) => ({
		id: `${name}-${presetId}`,
		presetId,
	}));
const MAC64 = host("mac64");
const STUDIO32 = host("studio32").reverse();
const SOL = {
	title: "Sol High",
	agentId: "mac64-codex",
	presetId: "codex",
	modelId: "gpt-6.2-sol",
	effort: "high",
};

interface Props {
	agents: typeof MAC64 | null;
	host?: string | null;
	opening?: string;
}

function open(agents: typeof MAC64 | null) {
	const setModel = mock((_model: string, _effort?: string) => {});
	const view = renderHook(
		(props: Props) => {
			const [preferred, selectAgent] = useState("mac64-claude");
			const agents = props.agents ?? [];
			const valid = agents.some(({ id }) => id === preferred);
			const selected =
				valid || !props.agents ? preferred : (agents[0]?.id ?? "none");
			return {
				selected,
				selectAgent,
				...useFleetModelPick({
					opening: props.opening ?? "first",
					host: props.host === undefined ? "mac64" : props.host,
					agents,
					agentsReady: props.agents !== null,
					selectedAgentId: selected,
					selectAgent,
					setModel,
				}),
			};
		},
		{ initialProps: { agents } as Props },
	);
	return { ...view, setModel, now: () => view.result.current };
}

test("a pick made before the host lists its agents waits, then sets agent and model", () => {
	const box = open(null);
	act(() => box.now().pick(SOL));
	expect(box.now().waiting).toBe(true);
	expect(box.setModel).not.toHaveBeenCalled();
	box.rerender({ agents: STUDIO32 });
	expect(box.now().selected).toBe("studio32-codex");
	expect(box.setModel.mock.calls).toEqual([["gpt-6.2-sol", "high"]]);
	expect(box.now().waiting).toBe(false);
});

test("the agent follows to the next host, and the model is set only once", () => {
	const box = open(MAC64);
	act(() => box.now().pick(SOL));
	expect(box.now().selected).toBe("mac64-codex");
	expect(box.now().waiting).toBe(false);
	box.rerender({ agents: null, host: "studio32" });
	expect(box.now().waiting).toBe(true);
	box.rerender({ agents: STUDIO32, host: "studio32" });
	expect(box.now().waiting).toBe(false);
	expect(box.now().selected).toBe("studio32-codex");
	expect(box.setModel).toHaveBeenCalledTimes(1);
});

test("an agent switched by hand ends the pick", () => {
	const box = open(MAC64);
	act(() => box.now().pick(SOL));
	act(() => {
		box.now().forget();
		box.now().selectAgent("mac64-claude");
	});
	box.rerender({ agents: STUDIO32, host: "studio32" });
	expect(box.now().selected).toBe("studio32-claude");
});

test("the agent on show follows to a host that lists another first", () => {
	const box = open(MAC64);
	box.rerender({ agents: null, host: "studio32" });
	expect(box.now().waiting).toBe(true);
	box.rerender({ agents: STUDIO32, host: "studio32" });
	expect(box.now().selected).toBe("studio32-claude");
	expect(box.now().waiting).toBe(false);
	act(() => {
		box.now().forget();
		box.now().selectAgent("studio32-codex");
	});
	expect(box.now().selected).toBe("studio32-codex");
	box.rerender({ agents: MAC64 });
	expect(box.now().selected).toBe("mac64-codex");
	expect(box.setModel).not.toHaveBeenCalled();
});

test("the agent on show is not carried to the cloud, and comes back after it", () => {
	const box = open(MAC64);
	box.rerender({ agents: STUDIO32, host: null });
	expect(box.now().selected).toBe("studio32-codex");
	box.rerender({ agents: STUDIO32, host: "studio32" });
	expect(box.now().selected).toBe("studio32-claude");
});

test("a host without the agent never blocks a send", () => {
	const box = open(null);
	act(() => box.now().pick(SOL));
	box.rerender({
		agents: STUDIO32.filter(({ presetId }) => presetId === "claude"),
	});
	expect(box.now().waiting).toBe(false);
	box.rerender({ agents: [] });
	expect(box.now().waiting).toBe(false);
	expect(box.setModel).not.toHaveBeenCalled();
});

test("a pick still waiting ends with its opening", () => {
	const box = open(null);
	act(() => box.now().pick(SOL));
	box.rerender({ agents: null, opening: "second" });
	expect(box.now().waiting).toBe(false);
	box.rerender({ agents: MAC64, opening: "second" });
	expect(box.now().selected).toBe("mac64-claude");
	expect(box.setModel).not.toHaveBeenCalled();
});

test("an agent carried between hosts leaves the cloud default alone", () => {
	const box = open(MAC64);
	box.rerender({ agents: STUDIO32, host: "studio32" });
	expect(box.now().selected).toBe("studio32-claude");
	const cloud = host("cloud").reverse();
	box.rerender({ agents: cloud, host: null });
	expect(box.now().selected).toBe("cloud-codex");
	expect(box.now().waiting).toBe(false);
});

test("a pick never set is not carried when the opening and the host change together", () => {
	const box = open(MAC64);
	box.rerender({ agents: null });
	act(() => box.now().pick(SOL));
	box.rerender({ agents: null, host: "studio32", opening: "second" });
	box.rerender({ agents: STUDIO32, host: "studio32", opening: "second" });
	expect(box.now().selected).toBe("studio32-claude");
	expect(box.setModel).not.toHaveBeenCalled();
});
