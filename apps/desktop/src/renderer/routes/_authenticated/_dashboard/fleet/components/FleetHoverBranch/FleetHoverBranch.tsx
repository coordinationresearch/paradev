import { useLingui } from "@lingui/react/macro";
import { LuExternalLink, LuGitBranch, LuPencil } from "react-icons/lu";

/** The hover card's last line: the branch, its rename and its GitHub page. */
export function FleetHoverBranch({
	branch,
	githubUrl,
	onEdit,
}: {
	branch: string;
	githubUrl: string | null;
	onEdit?: (branch: string) => void;
}) {
	const { t } = useLingui();
	return (
		<div className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
			<LuGitBranch className="size-3 shrink-0" />
			{onEdit ? (
				<button
					type="button"
					onClick={() => onEdit(branch)}
					className="group/branch flex min-w-0 flex-1 items-center gap-1 text-left font-mono hover:text-foreground"
					aria-label={t({ message: "Rename branch" })}
				>
					<span className="truncate">{branch}</span>
					<LuPencil className="size-3 shrink-0 opacity-0 transition-opacity group-hover/branch:opacity-100 group-focus-visible/branch:opacity-100" />
				</button>
			) : (
				<code className="min-w-0 flex-1 truncate font-mono">{branch}</code>
			)}
			{githubUrl && (
				<a
					href={githubUrl}
					target="_blank"
					rel="noopener noreferrer"
					className="shrink-0 hover:text-foreground"
					aria-label={t({ message: "Open branch on GitHub" })}
				>
					<LuExternalLink className="size-3" />
				</a>
			)}
		</div>
	);
}
