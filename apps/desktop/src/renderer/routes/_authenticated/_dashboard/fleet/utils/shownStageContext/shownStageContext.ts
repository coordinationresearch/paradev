import { createContext, useContext } from "react";
import type { FolderStage } from "../orderSidebar";

const ShownStageContext = createContext<FolderStage | null>(null);

export const ShownStageProvider = ShownStageContext.Provider;

/** The stage a Priority, Recent or Queue row shows before its name, or null in every other row. */
export const useShownStage = () => useContext(ShownStageContext);
