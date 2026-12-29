const FADE_MS = 150;

/** What tells the rest of the app that an element is the real one. */
const IDENTITY = ["id", "role", "tabindex", "data-state", "data-slot"];

/** Fades out a still copy of each element. The elements themselves can go at once. */
export function fadeOutCopy(elements: Iterable<HTMLElement>): void {
	if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
	for (const element of elements) {
		const { opacity } = getComputedStyle(element);
		const copy = element.cloneNode(true) as HTMLElement;
		for (const name of copy.getAttributeNames()) {
			if (IDENTITY.includes(name) || name.startsWith("data-fleet-"))
				copy.removeAttribute(name);
		}
		copy.inert = true;
		copy.setAttribute("aria-hidden", "true");
		copy.style.animation = "none";
		copy.style.pointerEvents = "none";
		document.body.append(copy);
		const fade = copy.animate([{ opacity }, { opacity: 0 }], {
			duration: FADE_MS,
			easing: "ease-out",
			fill: "forwards",
		});
		const remove = () => copy.remove();
		fade.finished.then(remove, remove);
	}
}
