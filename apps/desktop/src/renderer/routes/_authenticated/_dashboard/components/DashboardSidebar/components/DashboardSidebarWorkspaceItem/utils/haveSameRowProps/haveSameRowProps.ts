const isObject = (value: unknown): value is object =>
	typeof value === "object" && value !== null;

function haveSameFields(
	left: object,
	right: object,
	isSame: (left: unknown, right: unknown) => boolean,
): boolean {
	const fields = Object.entries(left);
	const others = right as Record<string, unknown>;
	return (
		fields.length === Object.keys(right).length &&
		fields.every(([key, value]) => key in right && isSame(value, others[key]))
	);
}

const isSameData = (left: unknown, right: unknown): boolean =>
	Object.is(left, right) ||
	(isObject(left) &&
		isObject(right) &&
		JSON.stringify(left) === JSON.stringify(right));

const isSameProp = (left: unknown, right: unknown): boolean =>
	Object.is(left, right) ||
	(isObject(left) &&
		isObject(right) &&
		haveSameFields(left, right, isSameData));

/** Each list copies its workspaces when one of them changes, so a row compares what is in them. */
export const haveSameRowProps = <Props extends object>(
	left: Readonly<Props>,
	right: Readonly<Props>,
): boolean => haveSameFields(left, right, isSameProp);
