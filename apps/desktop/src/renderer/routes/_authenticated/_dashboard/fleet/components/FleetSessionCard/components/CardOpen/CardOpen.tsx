import { Button } from "@superset/ui/button";
import { useOpenFromGrid } from "../../../../hooks/useOpenFromGrid";
import { useTileViews } from "../../../../hooks/useTileViews";
import type { Stage } from "../../../../utils/queue";
import { CardKey } from "../CardKey";

/** In the reply box Enter sends what the user typed. */
const NOT_IN_BOX = "group-has-[textarea:focus]/card:opacity-40!";

/** Opens the session, with its newest page in front where it wants the user to look at one. */
export function CardOpen({
	workspaceId,
	stage,
	showsPage,
	className,
	onOpen,
	onClose,
}: {
	workspaceId: string;
	stage: Stage;
	showsPage: boolean;
	/** The look of the button where it isn't the card's main one. */
	className: string;
	onOpen?: () => void;
	onClose: () => void;
}) {
	const { views } = useTileViews(workspaceId, stage);
	const openPage = useOpenFromGrid();
	const page = showsPage && views.find((view) => view.kind === "page");
	if (page) {
		return (
			<Button
				size="sm"
				data-card-key="open"
				className="h-7 gap-1.5 px-2.5 text-xs"
				title={page.title}
				onClick={() => {
					onClose();
					openPage(workspaceId, null, page.key);
				}}
			>
				Open page
				<CardKey keys="↵" className={NOT_IN_BOX} />
			</Button>
		);
	}
	if (!onOpen) return null;
	return (
		<Button
			size="sm"
			variant="ghost"
			data-card-key="open"
			className={className}
			onClick={() => {
				onClose();
				onOpen();
			}}
		>
			Open
			<CardKey keys="↵" className={NOT_IN_BOX} />
		</Button>
	);
}
