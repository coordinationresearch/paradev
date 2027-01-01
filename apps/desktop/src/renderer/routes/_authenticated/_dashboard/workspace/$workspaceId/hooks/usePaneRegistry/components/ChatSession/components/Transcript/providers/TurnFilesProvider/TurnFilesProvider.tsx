import { createContext, useContext } from "react";

/** Fleet: a turn's files are a count until the user presses it. */
export interface TurnFiles {
	/** The files it changed. */
	pathsOf: (turnId: string) => readonly string[];
	/** The newest turn, where it ends on a closing card: that card says where its files are. */
	cardTurnId: string | null;
	isOpen: (turnId: string) => boolean;
	toggle: (turnId: string) => void;
}

/** Null where the files stay in ParaDev's own card. */
const TurnFilesContext = createContext<TurnFiles | null>(null);

export const TurnFilesProvider = TurnFilesContext.Provider;

export const useTurnFiles = () => useContext(TurnFilesContext);
