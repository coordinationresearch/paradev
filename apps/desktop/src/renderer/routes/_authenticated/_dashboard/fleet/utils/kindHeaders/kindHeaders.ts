import { useLayoutEffect } from "react";
import { create } from "zustand";
import type { CleanStage } from "../cleanChoices";

/** What a heading of One list shows, for the heading and its pinned copy. */
export interface KindHeader {
	kind: CleanStage;
	/** Null when it lists only the open session, since View has its stage off. */
	count: number | null;
	/** Its rows on screen. */
	shown: readonly { id: string }[];
	isFolded: boolean;
	/** Whether the queue's number opens its first row. */
	isFirstOpen: boolean;
}

const NONE: ReadonlyMap<string, KindHeader> = new Map();

export const useKindHeadersStore = create<{
	headers: ReadonlyMap<string, KindHeader>;
}>()(() => ({ headers: NONE }));

export function useKindHeaders(headers: readonly KindHeader[]): void {
	useLayoutEffect(() => {
		useKindHeadersStore.setState({
			headers: new Map(headers.map((header) => [header.kind, header])),
		});
		return () => useKindHeadersStore.setState({ headers: NONE });
	}, [headers]);
}
