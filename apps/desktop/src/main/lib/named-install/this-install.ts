import { env, getWorkspaceName } from "shared/env.shared";
import { ignoresWindowUse, installName, isTestCopy } from "./test-copy";

/** Fleet: whether this process belongs to a test copy (test-copy.ts). */
export const IS_TEST_COPY = isTestCopy({
	name: getWorkspaceName(),
	production: process.env.NODE_ENV === "production",
	execPath: process.execPath,
	argv: process.argv,
});

export const IGNORES_WINDOW_USE = ignoresWindowUse(IS_TEST_COPY, process.argv);

export const INSTALL_NAME = installName(getWorkspaceName(), IS_TEST_COPY);

/** The installed app holds the build's own port. */
export const NOTIFICATIONS_PORT =
	env.DESKTOP_NOTIFICATIONS_PORT + (IS_TEST_COPY ? 1 : 0);
