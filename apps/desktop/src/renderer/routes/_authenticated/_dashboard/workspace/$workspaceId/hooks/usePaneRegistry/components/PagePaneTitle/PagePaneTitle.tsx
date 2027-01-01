import { useIsHeaderInTabBar } from "@superset/panes";
import {
	DeletePageDialog,
	PageTitleMenu,
	RenamePageDialog,
} from "@superset/ui/page-comments";
import { FileText } from "lucide-react";
import { useState } from "react";
import { PreviousVersionButton } from "renderer/routes/_authenticated/_dashboard/components/PreviousVersionButton";
import { usePageHeaderData } from "renderer/routes/_authenticated/_dashboard/hooks/usePageHeaderData";
import type { PagePaneData } from "../../../../types";
import { usePagePaneUi } from "../../hooks/usePagePaneUi";
import { pagePaneLabel } from "../../utils/pagePaneLabel";

interface PagePaneTitleProps {
	data: PagePaneData;
	paneId: string;
	onClose: () => void;
	onOpenPage: (page: PagePaneData) => void;
}

export function PagePaneTitle({
	data,
	paneId,
	onClose,
	onOpenPage,
}: PagePaneTitleProps) {
	const {
		setShareOpen,
		menuOpen,
		setMenuOpen,
		previewVersion,
		setPreviewVersion,
		replacedVersion,
	} = usePagePaneUi(paneId);
	const isInTabBar = useIsHeaderInTabBar();
	const { page, versions, currentUserId, onRename, onDelete, onDuplicate } =
		usePageHeaderData({ ...data, version: previewVersion });
	const [deleteOpen, setDeleteOpen] = useState(false);
	const [renameOpen, setRenameOpen] = useState(false);

	if (!page) {
		if (isInTabBar) return null; // Its tab has the icon and title.
		return (
			<span className="flex min-w-0 items-center gap-2">
				<FileText className="size-3.5 shrink-0 text-muted-foreground" />
				<span className="truncate text-xs">{pagePaneLabel(data)}</span>
			</span>
		);
	}

	return (
		<span className="flex min-w-0 items-center">
			<PageTitleMenu
				page={page}
				versions={versions}
				editable={
					page.canEdit ??
					(currentUserId !== undefined &&
						currentUserId === page.createdByUserId)
				}
				isOwner={
					currentUserId !== undefined && currentUserId === page.createdByUserId
				}
				open={menuOpen}
				onOpenChange={setMenuOpen}
				onShare={() => {
					setMenuOpen(false);
					setShareOpen(true);
				}}
				onDelete={() => {
					setMenuOpen(false);
					setDeleteOpen(true);
				}}
				onDuplicate={async (title) => {
					const copy = await onDuplicate(title);
					if (copy) {
						onOpenPage({ slug: copy.slug, pageId: copy.id, title });
					}
				}}
				compact
				isAnchor={isInTabBar}
				onRename={() => {
					setMenuOpen(false);
					setRenameOpen(true);
				}}
				onPreviewVersion={setPreviewVersion}
			/>
			{replacedVersion !== null ? (
				<PreviousVersionButton
					version={replacedVersion}
					onBack={() => setPreviewVersion(replacedVersion)}
				/>
			) : null}
			<DeletePageDialog
				open={deleteOpen}
				onOpenChange={setDeleteOpen}
				title={page.title}
				versionCount={versions.length}
				onConfirm={async () => {
					await onDelete();
					onClose();
				}}
			/>
			<RenamePageDialog
				open={renameOpen}
				onOpenChange={setRenameOpen}
				title={page.title}
				onRename={onRename}
			/>
		</span>
	);
}
