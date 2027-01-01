import { useFleetSettings } from "../fleetSettings";
import { HEADING_HEIGHTS } from "../rowHeights";
import { slidBy } from "../rowSlide";
import { FADE_PX, type ListHeader, scrollTopUnderPins } from "./pinnedHeaders";

/** How tall a project's row is, at the height the user picked. */
export const headingHeight = () =>
	HEADING_HEIGHTS[useFleetSettings.getState().rowHeight];

/** Where `element` starts in the scroller's content, whatever a glide draws. */
function contentTop(scroller: Element, element: Element): number {
	return (
		element.getBoundingClientRect().top -
		scroller.getBoundingClientRect().top +
		scroller.scrollTop -
		slidBy(element)
	);
}

/** The sections whose headers pin, as `data-fleet-section` names them. */
const PINNED_SECTIONS = ["priority", "recent", "queue", "sessions"] as const;
export type PinnedSection = (typeof PINNED_SECTIONS)[number];

const HEADERS = [
	"[data-fleet-project]",
	"[data-fleet-kind]",
	...PINNED_SECTIONS.map((section) => `[data-fleet-section="${section}"]`),
].join();

/** Every header the list draws that can pin, top to bottom. A folded section draws no projects. */
export function readListHeaders(scroller: Element): ListHeader[] {
	return [...scroller.querySelectorAll<HTMLElement>(HEADERS)].map((element) => {
		const top = contentTop(scroller, element);
		const { fleetSection, fleetKind, fleetProject } = element.dataset;
		if (fleetKind)
			return {
				id: fleetKind,
				kind: "stage",
				top,
				height: element.offsetHeight,
				pins: true,
			};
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
			height: headingHeight(),
			pins:
				!element.closest("[data-fleet-tier]") &&
				!element.matches("[data-fleet-quiet]") &&
				!element.querySelector("[data-fleet-quiet]"),
		};
	});
}

/** Scrolls the sidebar until `target` sits right under the pinned headers, or under the list's faded edge when none pin. */
export function scrollUnderPins(target: Element): void {
	const scroller = target.closest(".overflow-y-auto");
	if (!scroller) return;
	const top = contentTop(scroller, target);
	scroller.scrollTo({
		top: useFleetSettings.getState().sticksHeaders
			? scrollTopUnderPins(
					readListHeaders(scroller),
					top,
					scroller.getBoundingClientRect().height,
					headingHeight(),
				)
			: top - FADE_PX,
		behavior: "smooth",
	});
}
