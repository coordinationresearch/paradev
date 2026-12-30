import { cn } from "@superset/ui/utils";
import { LuEllipsis } from "react-icons/lu";
import type { MenuParts } from "renderer/lib/menuParts";
import { ProjectThumbnail } from "renderer/routes/_authenticated/components/ProjectThumbnail";
import { type MoveProject, useMoveChoices } from "../../hooks/useMoveChoices";
import { FleetMoveIcon } from "../FleetMoveIcon";

/** How many projects the menu lists before "More projects". */
const PROJECTS_SHOWN = 5;

interface FleetMoveItemsProps {
	parts: MenuParts;
	workspaceId: string;
}

/** The Macs a session can go to, the agents that can take it over where it is, then the other projects. */
export function FleetMoveItems({ parts, workspaceId }: FleetMoveItemsProps) {
	const { Item, Separator, Sub, SubTrigger, SubContent } = parts;
	const icon = cn("shrink-0", parts.iconClassName);
	const choices = useMoveChoices(workspaceId);
	if (!choices) return null;
	const { macs, agents, projects, hiddenProjects, moveTo } = choices;
	const more = [...projects.slice(PROJECTS_SHOWN), ...hiddenProjects];
	const projectItem = (project: MoveProject) => (
		<Item key={project.key} onSelect={() => moveTo(project)}>
			<span className={icon}>
				<ProjectThumbnail
					className="size-4 text-[10px]"
					projectName={project.name}
					iconUrl={project.iconUrl}
					color={project.color}
				/>
			</span>
			<span className="truncate">{project.name}</span>
		</Item>
	);

	return (
		<>
			{macs.map((mac) => (
				<Item key={mac.key} onSelect={() => moveTo(mac)}>
					<span className={icon}>
						<FleetMoveIcon image={mac.image} />
					</span>
					{mac.name}
				</Item>
			))}
			{macs.length > 0 && <Separator />}
			{agents.map((agent) => (
				<Item key={agent.key} onSelect={() => moveTo(agent)}>
					<span className={icon}>
						<FleetMoveIcon />
					</span>
					{agent.name}
				</Item>
			))}
			{(projects.length > 0 || more.length > 0) && agents.length > 0 && (
				<Separator />
			)}
			{projects.slice(0, PROJECTS_SHOWN).map(projectItem)}
			{more.length > 0 && (
				<Sub>
					<SubTrigger>
						<LuEllipsis className={cn("size-4", icon)} />
						More projects
					</SubTrigger>
					<SubContent className="max-h-80 min-w-40 max-w-72 overflow-y-auto">
						{more.map(projectItem)}
					</SubContent>
				</Sub>
			)}
		</>
	);
}
