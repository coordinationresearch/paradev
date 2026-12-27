import { useEffect, useState } from "react";

/** Fleet: resolves the first time the page is on screen. */
export function useFirstShown(isShown: boolean): Promise<void> {
	const [first] = useState(() => Promise.withResolvers<void>());
	useEffect(() => {
		if (isShown) first.resolve();
	}, [first, isShown]);
	return first.promise;
}
