/** `text.slice(0, maxChars)` that never ends on half of a surrogate pair. */
export function sliceStart(text: string, maxChars: number): string {
	return text.slice(0, maxChars).replace(/[\uD800-\uDBFF]$/, "");
}

/** The last `maxChars` of `text`, never starting on half of a surrogate pair. */
export function sliceEnd(text: string, maxChars: number): string {
	return maxChars > 0
		? text.slice(-maxChars).replace(/^[\uDC00-\uDFFF]/, "")
		: "";
}
