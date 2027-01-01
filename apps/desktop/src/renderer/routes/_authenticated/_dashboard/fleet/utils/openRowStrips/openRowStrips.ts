import { create } from "zustand";

/** A strip on show, and the terminal it is under. */
interface OpenRowStrip {
	id: string;
	terminal: string;
}

/** The strip that draws the row for an item prepared in `terminal`. */
export const drawingStrip = (
	strips: readonly OpenRowStrip[] | undefined,
	terminal: string | undefined,
) => (strips?.find((strip) => strip.terminal === terminal) ?? strips?.[0])?.id;

/**
 * The strips on show in a workspace with something to open, by its place. One
 * draws the Open row: the first under the next item's own terminal, or else the
 * first there is. With none, the workspace's footer does.
 */
export const useOpenRowStripsStore = create<{
	strips: ReadonlyMap<string, readonly OpenRowStrip[]>;
	/** Returns the strip's way out. */
	enter: (place: string, strip: OpenRowStrip) => () => void;
}>((set) => {
	const change = (
		place: string,
		next: (strips: readonly OpenRowStrip[]) => OpenRowStrip[],
	) =>
		set(({ strips }) => {
			const changed = new Map(strips);
			const left = next(strips.get(place) ?? []);
			if (left.length > 0) changed.set(place, left);
			else changed.delete(place);
			return { strips: changed };
		});
	return {
		strips: new Map(),
		enter: (place, strip) => {
			change(place, (strips) => [...strips, strip]);
			return () =>
				change(place, (strips) => strips.filter((other) => other !== strip));
		},
	};
});
