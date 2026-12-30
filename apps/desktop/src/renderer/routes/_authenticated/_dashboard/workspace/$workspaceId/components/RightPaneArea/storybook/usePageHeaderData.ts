export function usePageHeaderData() {
	return {
		page: null,
		threads: [],
		canComment: true,
		onRefresh: async () => {},
	};
}
