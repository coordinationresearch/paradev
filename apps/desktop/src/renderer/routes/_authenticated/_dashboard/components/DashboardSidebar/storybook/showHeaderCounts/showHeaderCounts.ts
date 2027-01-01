/** A story's `beforeEach` that draws every header's counts and "+", as if each were pointed at: its pointer never sets `:hover`. */
export function showHeaderCounts() {
	const style = document.createElement("style");
	style.textContent =
		"[data-fleet-counts] { width: auto !important; min-width: 3.5rem !important; opacity: 1 !important; transition: none !important; } [data-fleet-new] { width: 1.25rem !important; opacity: 1 !important; transition: none !important; }";
	document.head.append(style);
	return () => style.remove();
}
