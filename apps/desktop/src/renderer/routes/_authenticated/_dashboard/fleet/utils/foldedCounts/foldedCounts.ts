import { useLayoutEffect } from "react";
import { create } from "zustand";

type CountedSection = "recent" | "queue";

/** The count each header shows while its section is folded, null while it's open, for the header's pinned copy. */
export const useFoldedCountsStore = create<
	Record<CountedSection, number | null>
>()(() => ({ recent: null, queue: null }));

export function useFoldedCount(
	section: CountedSection,
	count: number | null,
): void {
	useLayoutEffect(() => {
		useFoldedCountsStore.setState({ [section]: count });
		return () => useFoldedCountsStore.setState({ [section]: null });
	}, [section, count]);
}
