import { FLEET_CARD_PAD, FLEET_PROJECT_ROW_HEIGHT } from "../sidebarLayout";
import { type ListHeader, scrollTopUnderPins } from "./pinnedHeaders";

/** Where `element` starts in the scroller's content. */
function contentTop(scroller: Element, element: Element): number {
	return (
		element.getBoundingClientRect().top -
		scroller.getBoundingClientRect().top +
		scroller.scrollTop
	);
}

/** The sections whose headers pin, as `data-fleet-section` names them. */
export type PinnedSection = "priority" | "sessions";
const PINNED_SECTIONS: readonly PinnedSection[] = ["priority", "sessions"];

const HEADERS = [
	"[data-fleet-project]",
	...PINNED_SECTIONS.map((section) => `[data-fleet-section="${section}"]`),
].join();

/** Every header the list draws that can pin, top to bottom. A folded section draws no projects. */
export function readListHeaders(scroller: Element): ListHeader[] {
	return [...scroller.querySelectorAll<HTMLElement>(HEADERS)].map((element) => {
		const top = contentTop(scroller, element);
		const { fleetSection, fleetProject } = element.dataset;
		if (fleetSection)
			return {
				id: fleetSection,
				kind: "section",
				top,
				height: element.offsetHeight,
				pins: true,
			};
		return {
			id: fleetProject ?? "",
			kind: "project",
			top: element.querySelector("[data-fleet-level]")
				? top + FLEET_CARD_PAD
				: top,
			height: FLEET_PROJECT_ROW_HEIGHT,
			pins:
				!element.closest("[data-fleet-tier]") &&
				!element.querySelector("[data-fleet-quiet]"),
		};
	});
}

/** Scrolls the sidebar until `target` sits right under the pinned headers. */
export function scrollUnderPins(target: Element): void {
	const scroller = target.closest(".overflow-y-auto");
	if (!scroller) return;
	// A section's header sits inside its card, so the card's edge is what lands there.
	const edge = target.matches("[data-fleet-section]")
		? (target.closest("[data-fleet-level]") ?? target)
		: target;
	scroller.scrollTo({
		top: scrollTopUnderPins(
			readListHeaders(scroller),
			contentTop(scroller, edge),
			scroller.getBoundingClientRect().height,
			FLEET_PROJECT_ROW_HEIGHT,
		),
		behavior: "smooth",
	});
}
