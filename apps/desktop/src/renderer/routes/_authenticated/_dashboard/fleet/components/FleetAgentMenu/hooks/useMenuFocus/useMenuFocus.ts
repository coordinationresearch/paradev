import { useEffect, useRef } from "react";
import { focusNext } from "../../../../utils/arrowKeys";

/** Puts the keyboard on the menu's picked row. Until the model is read no row is picked, so the menu itself has it and Enter picks nothing. */
export function useMenuFocus(isOpen: boolean, isRead: boolean) {
	const ref = useRef<HTMLDivElement>(null);
	useEffect(() => {
		const menu = ref.current;
		if (isOpen && isRead && menu && document.activeElement === menu)
			focusNext(menu, "down");
	}, [isOpen, isRead]);
	const onOpenAutoFocus = (event: Event) => {
		event.preventDefault();
		ref.current?.focus();
		if (isRead && ref.current) focusNext(ref.current, "down");
	};
	return { ref, onOpenAutoFocus };
}
