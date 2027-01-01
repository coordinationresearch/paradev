/** One numbered question. */
export interface FleetAsk {
	/** The number the reply gives it: a second round starts at Q5. */
	n: number;
	title: string;
	body: string;
	/** "" when it recommends nothing. */
	rec: string;
}

/** A website a reply links, in the words of its link. */
export interface FleetSaidLink {
	title: string;
	url: string;
}

/** What an agent said last, and what the user last asked it. */
export interface FleetSaid {
	/** "submit" while its turn runs, "failed" when the turn ended on an error. */
	kind: "stop" | "submit" | "failed";
	/** When it was said, in epoch ms. */
	at: number;
	/** The reply's closing line, or a running turn's newest words. */
	line: string;
	asked: string;
	/** When the user asked it, in epoch ms. */
	askedAt?: number;
	/** The questions of a reply that waits on the user, with what the agent recommends. */
	asks?: FleetAsk[];
	/** The agent session that said it, or its transcript's name, which ends in it. */
	session?: string;
	/** The start of what the reply says before its closing line, one paragraph a line. */
	above?: string;
	/** What the reply says nobody checked. */
	unverified?: string;
	/** The websites a finished reply sends the user to, in its order. */
	links?: FleetSaidLink[];
}
