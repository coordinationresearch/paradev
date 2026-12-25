import { createContext, useContext } from "react";
import type { Stage } from "../queue";

const QueueStageContext = createContext<Stage | null>(null);

export const QueueStageProvider = QueueStageContext.Provider;

/** The stage of the session whose Queue row this is in, or null in every other row. */
export const useQueueStage = () => useContext(QueueStageContext);
