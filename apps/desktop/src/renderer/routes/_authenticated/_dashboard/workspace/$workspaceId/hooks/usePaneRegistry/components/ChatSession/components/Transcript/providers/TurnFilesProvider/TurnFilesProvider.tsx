import { createContext, useContext } from "react";

/** Fleet: a turn's files are a count until the user presses it. */
export interface TurnFiles {
	/** The files it changed. */
	pathsOf: (turnId: string) => readonly string[];
	/** The turn whose closing card has the count. Any other has it beside its reply's time. */
	cardTurnId: string | null;
	isOpen: (turnId: string) => boolean;
	toggle: (turnId: string) => void;
}

/** Null where the files stay in ParaDev's own card. */
const TurnFilesContext = createContext<TurnFiles | null>(null);

export const TurnFilesProvider = TurnFilesContext.Provider;

export const useTurnFiles = () => useContext(TurnFilesContext);
