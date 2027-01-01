import type { ToasterProps } from "@superset/ui/sonner";

type Timed = Parameters<NonNullable<ToasterProps["durationFor"]>>[0];

const ERROR_MS = 10_000;

export const isError = ({ type }: Pick<Timed, "type">) => type === "error";

export function durationFor(toast: Pick<Timed, "type" | "action">) {
	if (!isError(toast)) return undefined;
	return toast.action ? Number.POSITIVE_INFINITY : ERROR_MS;
}
