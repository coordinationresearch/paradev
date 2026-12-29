const CORNER_CUT =
	"radial-gradient(circle at 12.5px 12px, transparent 4.6px, black 4.9px)";

/**
 * A Mac's SF Symbol in the text color, crossed out when the Mac doesn't
 * answer, with a question mark in its corner while its load isn't known. The
 * main process draws the symbol; here it is only a mask.
 */
export function FleetMacIcon({
	image,
	crossed = false,
	unknown = false,
}: {
	image: string;
	crossed?: boolean;
	unknown?: boolean;
}) {
	return (
		<span aria-hidden="true" className="relative block size-4">
			<span
				className="block size-full bg-current"
				style={{
					// One property: a change to `mask` resets a separate `maskComposite`.
					mask: `url("${image}") center / contain no-repeat${unknown ? ` intersect, ${CORNER_CUT}` : ""}`,
				}}
			/>
			{unknown && (
				<span className="absolute -right-0.5 -bottom-0.5 w-2 text-center font-bold text-[9px] leading-[10px]">
					?
				</span>
			)}
			{crossed && (
				<svg
					aria-hidden="true"
					viewBox="0 0 16 16"
					className="absolute inset-0 size-full"
					stroke="currentColor"
					strokeWidth={1.4}
					strokeLinecap="round"
				>
					<path d="M1.5 1.5l13 13" />
				</svg>
			)}
		</span>
	);
}
