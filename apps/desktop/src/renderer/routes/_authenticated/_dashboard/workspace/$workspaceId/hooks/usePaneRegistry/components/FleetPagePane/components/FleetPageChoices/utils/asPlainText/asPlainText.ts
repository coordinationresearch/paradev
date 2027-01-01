const MAX_SHOWN = 200;

/** Characters that draw nothing or turn the text around: a page could hide a word with them. */
const HIDDEN =
	/[\p{Cc}\p{Zl}\p{Zp}\u00ad\u061c\u115f\u1160\u180e\u200b\u200e\u200f\u202a-\u202e\u2060-\u206f\u3164\ufeff\uffa0]/gu;

const spelledOut = (char: string) =>
	`\\u${char.charCodeAt(0).toString(16).padStart(4, "0")}`;

/** A page's own words, safe to read in the app's bar. */
export function asPlainText(text: string): string {
	const plain = text.slice(0, MAX_SHOWN + 1).replace(HIDDEN, spelledOut);
	return text.length > MAX_SHOWN ? `${plain.slice(0, MAX_SHOWN)}…` : plain;
}
