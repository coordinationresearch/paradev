import { afterAll, afterEach, expect, test } from "bun:test";
import { GlobalRegistrator } from "@happy-dom/global-registrator";

const alreadyRegistered = GlobalRegistrator.isRegistered;
if (!alreadyRegistered) GlobalRegistrator.register();
const { cleanup, renderHook } = await import("@testing-library/react");
const { useChatKey } = await import("./useChatKey");

afterEach(cleanup);
afterAll(async () => {
	if (!alreadyRegistered) await GlobalRegistrator.unregister();
});

/** Which chats in a row of files are the same one. */
function keysFor(files: (string | undefined)[]): number[] {
	const { result, rerender } = renderHook(({ file }) => useChatKey(file), {
		initialProps: { file: files[0] },
	});
	return files.map((file) => {
		rerender({ file });
		return result.current;
	});
}

test("a chat that began before its file is the same chat after", () => {
	expect(keysFor([undefined, "one", "one"])).toEqual([0, 0, 0]);
});

test("another file is another chat", () => {
	expect(keysFor(["one", "two"])).toEqual([0, 1]);
});

test("after /clear, the next first message begins one new chat", () => {
	expect(keysFor(["one", undefined, "two"])).toEqual([0, 1, 1]);
});
