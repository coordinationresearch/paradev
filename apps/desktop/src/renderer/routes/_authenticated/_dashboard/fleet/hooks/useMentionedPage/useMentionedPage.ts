import { useMemo } from "react";
import { type MentionedPage, mentionedPage } from "../../utils/mentionedPage";
import { useSessionPages } from "../useSessionPages";

/** The session's page that a reply's closing line sends the user to. */
export function useMentionedPage(
	workspaceId: string,
	line: string,
): MentionedPage | null {
	const pages = useSessionPages(workspaceId);
	return useMemo(() => mentionedPage(line, pages), [line, pages]);
}
