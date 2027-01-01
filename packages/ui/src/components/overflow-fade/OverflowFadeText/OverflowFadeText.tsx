"use client";

import type { ComponentPropsWithoutRef } from "react";
import { useOverflowFade } from "../../../hooks/use-overflow-fade";
import { cn } from "../../../lib/utils";

interface OverflowFadeTextProps extends ComponentPropsWithoutRef<"span"> {
	/**
	 * Override the fade class for specialized text treatments. The default right
	 * fade is the expected choice for single-line labels.
	 */
	fadeClassName?: string;
}

export function OverflowFadeText({
	className,
	fadeClassName = "fade-edge-r",
	children,
	...props
}: OverflowFadeTextProps) {
	const { ref, hasOverflowX } = useOverflowFade<HTMLSpanElement>({
		observeChildren: true,
		observeParent: true,
	});

	return (
		<span
			ref={ref}
			className={cn(
				"min-w-0 overflow-hidden whitespace-nowrap",
				hasOverflowX && fadeClassName,
				className,
			)}
			{...props}
		>
			{/* Text that changes length leaves the outer box's size alone, so the
			    observer watches this one: only a box, not inline text, reports one. */}
			<span className="inline-block">{children}</span>
		</span>
	);
}
