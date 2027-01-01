import type { IconType } from "react-icons";
import {
	LuAppWindow,
	LuFileText,
	LuGlobe,
	LuLink,
	LuMessageCircle,
	LuMonitor,
	LuSettings,
	LuSmartphone,
} from "react-icons/lu";

interface ItemKind {
	name: string;
	Icon: IconType;
	color: string;
}

/** What each kind of item is, and its mark. */
const KINDS: Record<string, ItemKind> = {
	page: { name: "Page", Icon: LuFileText, color: "[--hue:#006ed9]" },
	url: { name: "Link", Icon: LuLink, color: "[--hue:#006ed9]" },
	core: { name: "Tab in Core", Icon: LuGlobe, color: "[--hue:#006ed9]" },
	app: { name: "App", Icon: LuAppWindow, color: "[--hue:#6d727a]" },
	settings: { name: "Settings", Icon: LuSettings, color: "[--hue:#6d727a]" },
	screen: { name: "Screen", Icon: LuMonitor, color: "[--hue:#6d727a]" },
	iphone: {
		name: "Opens on your iPhone",
		Icon: LuSmartphone,
		color: "[--hue:#00892f]",
	},
	step: {
		name: "On your iPhone",
		Icon: LuSmartphone,
		color: "[--hue:#00892f]",
	},
	message: { name: "Message", Icon: LuMessageCircle, color: "[--hue:#6d727a]" },
};
const OTHER: ItemKind = { name: "", Icon: LuLink, color: "[--hue:#6d727a]" };

export const itemKind = (kind = "") =>
	(Object.hasOwn(KINDS, kind) && KINDS[kind]) || OTHER;

/** The circle the icon is in, in its kind's color. */
export const ITEM_MARK_CLASSNAME =
	"bg-[linear-gradient(to_bottom,color-mix(in_oklab,var(--hue),white_14%),var(--hue))] text-white";
