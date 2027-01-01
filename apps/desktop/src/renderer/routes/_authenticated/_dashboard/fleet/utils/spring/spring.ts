export interface Spring {
	ms: number;
	/** For a CSS or Web Animations easing. */
	easing: string;
}

const STEPS = 30;
const SETTLED = 0.001;

/** A spring that doesn't bounce, as an easing the compositor can run. */
export function spring({
	stiffness,
	damping,
	mass,
}: {
	stiffness: number;
	damping: number;
	mass: number;
}): Spring {
	const speed = Math.sqrt(stiffness / mass);
	const ratio = Math.min(1, damping / (2 * Math.sqrt(stiffness * mass)));
	const turn = speed * Math.sqrt(1 - ratio * ratio);
	const leftAt = (seconds: number) => {
		const fade = Math.exp(-ratio * speed * seconds);
		if (turn < 0.01) return fade * (1 + speed * seconds);
		const lean = (ratio * speed) / turn;
		return fade * (Math.cos(turn * seconds) + lean * Math.sin(turn * seconds));
	};
	let seconds = 0;
	while (Math.abs(leftAt(seconds)) > SETTLED) seconds += 0.01;
	const values = Array.from({ length: STEPS + 1 }, (_, step) =>
		step === STEPS ? 1 : 1 - leftAt((step / STEPS) * seconds),
	);
	return {
		ms: Math.round(seconds * 1000),
		easing: `linear(${values.map((value) => value.toFixed(4)).join(", ")})`,
	};
}

/** The app's own springs, by its names for them. */
export const SPRINGS = {
	list: spring({ stiffness: 280, damping: 30, mass: 0.8 }),
	panel: spring({ stiffness: 240, damping: 28, mass: 1 }),
};
