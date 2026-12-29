import { FLEET_PROJECT_ROW_HEIGHT } from "../sidebarLayout";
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
const PINNED_SECTIONS = ["priority", "recent", "queue", "sessions"] as const;
export type PinnedSection = (typeof PINNED_SECTIONS)[number];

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
			top,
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
	scroller.scrollTo({
		top: scrollTopUnderPins(
			readListHeaders(scroller),
			contentTop(scroller, target),
			scroller.getBoundingClientRect().height,
			FLEET_PROJECT_ROW_HEIGHT,
		),
		behavior: "smooth",
	});
}
