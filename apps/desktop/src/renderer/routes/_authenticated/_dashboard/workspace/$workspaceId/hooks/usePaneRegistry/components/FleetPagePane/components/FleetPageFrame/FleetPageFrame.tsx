import { useLingui } from "@lingui/react/macro";
import { useEffect, useRef } from "react";

interface FleetPageFrameProps {
	url: string;
	onLoad: () => void;
	onFocus: () => void;
}

export function FleetPageFrame({ url, onLoad, onFocus }: FleetPageFrameProps) {
	const { t } = useLingui();
	const frame = useRef<HTMLIFrameElement>(null);
	const onFocusRef = useRef(onFocus);
	onFocusRef.current = onFocus;

	// A click inside the frame reaches this window only as a loss of focus.
	useEffect(() => {
		const onBlur = () => {
			if (document.activeElement === frame.current) onFocusRef.current();
		};
		window.addEventListener("blur", onBlur);
		return () => window.removeEventListener("blur", onBlur);
	}, []);

	return (
		<iframe
			ref={frame}
			src={url}
			title={t({ message: "Private page" })}
			sandbox="allow-scripts"
			referrerPolicy="no-referrer"
			onLoad={onLoad}
			className="ph-no-capture size-full border-0 bg-background"
		/>
	);
}
