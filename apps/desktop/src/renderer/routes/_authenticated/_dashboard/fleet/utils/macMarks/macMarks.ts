/**
 * A short mark for each Mac a sidebar row can be on: its name's first letter
 * ("Studio32" is S), and where two names share one, the letter and the
 * name's first digit ("M6", "M1"), else its first two letters. `here` is the
 * Mac the app runs on: its rows carry no mark, so it takes no letter.
 */
export function macMarks(
	names: readonly string[],
	here: readonly string[] = [],
): Map<string, string> {
	const skip = new Set(here);
	const unique = [...new Set(names)].filter(
		(name) => name.trim() !== "" && !skip.has(name),
	);
	const initial = (name: string) => (name.trim()[0] ?? "").toUpperCase();
	const shared = new Map<string, number>();
	for (const name of unique)
		shared.set(initial(name), (shared.get(initial(name)) ?? 0) + 1);
	return new Map(
		unique.map((name) => {
			const letter = initial(name);
			if (shared.get(letter) === 1) return [name, letter];
			const digit = /\d/u.exec(name)?.[0];
			return [name, digit ? `${letter}${digit}` : name.trim().slice(0, 2)];
		}),
	);
}
