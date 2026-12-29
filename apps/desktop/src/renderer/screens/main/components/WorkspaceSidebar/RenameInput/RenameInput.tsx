import { useEffect, useLayoutEffect, useRef } from "react";

interface RenameInputProps {
	value: string;
	onChange: (value: string) => void;
	onSubmit: () => void;
	onCancel: () => void;
	"aria-label": string;
	className?: string;
	maxLength?: number;
	/** Fleet: no menu is closing, so the first key typed already lands here. */
	focusAtOnce?: boolean;
}

export function RenameInput({
	value,
	onChange,
	onSubmit,
	onCancel,
	"aria-label": ariaLabel,
	className,
	maxLength,
	focusAtOnce = false,
}: RenameInputProps) {
	const inputRef = useRef<HTMLInputElement>(null);

	useLayoutEffect(() => {
		if (!focusAtOnce) return;
		// The caret starts at the end, and scrolling to it hides a long name's start.
		inputRef.current?.focus({ preventScroll: true });
		inputRef.current?.select();
	}, [focusAtOnce]);

	useEffect(() => {
		if (focusAtOnce) return;
		// Delay to allow context menu to fully close
		const timer = setTimeout(() => {
			if (inputRef.current) {
				inputRef.current.focus();
				inputRef.current.select();
			}
		}, 100);
		return () => clearTimeout(timer);
	}, [focusAtOnce]);

	const handleKeyDown = (e: React.KeyboardEvent) => {
		e.stopPropagation();
		if (e.key === "Enter") {
			e.preventDefault();
			onSubmit();
		} else if (e.key === "Escape") {
			e.preventDefault();
			onCancel();
		}
	};

	return (
		<input
			ref={inputRef}
			type="text"
			value={value}
			onChange={(e) => onChange(e.target.value)}
			onBlur={onSubmit}
			onKeyDown={handleKeyDown}
			onClick={(e) => e.stopPropagation()}
			onMouseDown={(e) => e.stopPropagation()}
			maxLength={maxLength}
			aria-label={ariaLabel}
			className={className}
		/>
	);
}
