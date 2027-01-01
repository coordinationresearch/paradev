interface Target {
	workspaceId: string;
	terminalId: string;
}

/** The calls that read and type in an agent's terminal, from the app or on its own Mac. */
export interface TerminalClient {
	terminal: {
		snapshot: { query(input: Target): Promise<{ text: string }> };
		writeInput: {
			mutate(input: Target & { data: string }): Promise<unknown>;
		};
		sendWhileRead: {
			mutate(
				input: Target & {
					text: string;
					sessionId: string | null;
					read: "live";
				},
			): Promise<{ sent: true } | { sent: false; why: string }>;
		};
	};
}
