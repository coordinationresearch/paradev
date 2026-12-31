/** A story's `beforeEach` that draws every header's counts, as if each were pointed at: its pointer never sets `:hover`. */
export function showHeaderCounts() {
	const style = document.createElement("style");
	style.textContent =
		"[data-fleet-counts] { width: auto !important; min-width: 3.5rem !important; opacity: 1 !important; }";
	document.head.append(style);
	return () => style.remove();
}
