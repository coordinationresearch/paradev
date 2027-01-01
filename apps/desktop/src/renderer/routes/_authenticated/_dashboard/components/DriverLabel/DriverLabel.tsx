import { cn } from "@superset/ui/utils";
import { useId } from "react";

/** A name, so it isn't translated. */
const NAME = "Driver";

const DOTS = [
	[699.1, 404],
	[512, 728],
	[324.9, 404],
] as const;

/** The app's mark and "Driver", over an answer that one press sent, or over the ones the user can send. */
export function DriverLabel({
	words = NAME,
	className,
}: {
	words?: string;
	className?: string;
}) {
	const cuts = useId();
	return (
		<span
			className={cn(
				"mr-0.5 inline-flex items-center gap-1.5 self-end font-medium font-sans text-muted-foreground text-xs",
				className,
			)}
		>
			<svg
				aria-hidden="true"
				className="size-[15px] shrink-0 text-[#e07a1f] dark:text-[#ff9e47]"
				fill="none"
				stroke="currentColor"
				strokeWidth="72"
				viewBox="200 200 624 624"
			>
				<mask
					height="624"
					id={cuts}
					maskUnits="userSpaceOnUse"
					width="624"
					x="200"
					y="200"
				>
					<rect
						fill="white"
						height="624"
						stroke="none"
						width="624"
						x="200"
						y="200"
					/>
					{DOTS.map(([x, y]) => (
						<circle cx={x} cy={y} fill="black" key={x} r="136" stroke="none" />
					))}
				</mask>
				<circle
					cx="512"
					cy="512"
					mask={`url(#${cuts})`}
					r="216"
					strokeOpacity="0.62"
				/>
				{DOTS.map(([x, y]) => (
					<circle cx={x} cy={y} key={x} r="72" />
				))}
			</svg>
			{words}
		</span>
	);
}
