/**
 * The filter `LAUNCHER_SHEET_CLASS` names, for inside each sheet that wears it.
 * A see-through window blurs to a see-through picture, and the sharp words
 * behind show between it, so this puts the theme's solid color under the blur.
 */
export function FleetSheetGlass() {
	return (
		<svg aria-hidden="true" className="absolute size-0">
			<filter
				id="fleet-sheet-solid"
				colorInterpolationFilters="sRGB"
				x="0"
				y="0"
				width="1"
				height="1"
			>
				<feFlood style={{ floodColor: "var(--background)" }} result="ground" />
				<feMerge>
					<feMergeNode in="ground" />
					<feMergeNode in="SourceGraphic" />
				</feMerge>
			</filter>
		</svg>
	);
}
