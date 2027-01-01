import { afterEach, describe, expect, test } from "bun:test";
import {
	Command,
	CommandInput,
	CommandItem,
	CommandList,
} from "@superset/ui/command";
import { act, cleanup, fireEvent, render } from "@testing-library/react";
import { useState } from "react";
import { useFirstRowStaysPicked, usePickMoves } from "./useFirstRowStaysPicked";

function List({
	query,
	rows,
	below = [],
}: {
	query: string;
	rows: string[];
	below?: string[];
}) {
	const [value, setValue] = useState("");
	const { noteKey, notePointer, hasMoved } = usePickMoves(query);
	useFirstRowStaysPicked(
		{ selectedValue: value, onSelectedValueChange: setValue, hasMoved },
		rows[0],
		query,
	);
	return (
		<Command
			shouldFilter={false}
			value={value}
			onValueChange={setValue}
			onKeyDown={noteKey}
			onPointerMove={notePointer}
		>
			<CommandInput value={query} />
			<CommandList>
				{[...rows, ...below].map((row) => (
					<CommandItem key={row} value={row}>
						{row}
					</CommandItem>
				))}
			</CommandList>
		</Command>
	);
}

const picked = (container: HTMLElement) =>
	container.querySelector('[cmdk-item][data-selected="true"]')?.textContent;

describe("useFirstRowStaysPicked", () => {
	afterEach(cleanup);

	test("the pick moves to a row that arrives above the first", async () => {
		const view = render(<List query="" rows={["clip", "chat"]} />);
		await act(async () =>
			view.rerender(<List query="bubble" rows={["clip"]} />),
		);
		expect(picked(view.container)).toBe("clip");
		await act(async () =>
			view.rerender(<List query="bubble" rows={["chat", "clip"]} />),
		);
		expect(picked(view.container)).toBe("chat");
	});

	test("the pick leaves a result below for the first row to arrive", async () => {
		const view = render(<List query="" rows={["clip"]} />);
		await act(async () =>
			view.rerender(<List query="bubble" rows={[]} below={["said"]} />),
		);
		expect(picked(view.container)).toBe("said");
		await act(async () =>
			view.rerender(<List query="bubble" rows={["chat"]} below={["said"]} />),
		);
		expect(picked(view.container)).toBe("chat");
	});

	test.each([
		[["ArrowDown"], "wizard"],
		[["ArrowDown", "ArrowUp"], "clip"],
	])("a pick the user moved with %p stays", async (keys, kept) => {
		const view = render(<List query="bubble" rows={["clip", "wizard"]} />);
		await act(async () => {});
		for (const key of keys) {
			await act(async () => {
				fireEvent.keyDown(view.container.querySelector("input") as Element, {
					key,
				});
			});
		}
		await act(async () =>
			view.rerender(<List query="bubble" rows={["chat", "clip", "wizard"]} />),
		);
		expect(picked(view.container)).toBe(kept);
	});
});
