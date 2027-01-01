import { expect, test } from "bun:test";
import { repeatedNames } from "./repeatedNames";

test("finds names repeated in one project, whatever their stage and time", () => {
	const session = (id: string, name: string, projectId: string) => ({
		id,
		name,
		projectId,
	});
	expect([
		...repeatedNames([
			session("a", "📱 iPhone Duo ⏳ 1h", "memo"),
			session("b", "📱 iPhone Duo 🟢 35m", "memo"),
			session("c", "📱 iPhone Duo ⏳ 2h", "cloudbar"),
			session("d", "📐 Duo list width ⏳ 2h", "memo"),
		]),
	]).toEqual(["a", "b"]);
});
