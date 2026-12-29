/** Fleet: the number a computer's name ends in, so "/128" finds Mac128 mid-sentence. */
export function computerNumber(name: string): string[] {
	return name.match(/\d+$/)?.slice(0, 1) ?? [];
}
