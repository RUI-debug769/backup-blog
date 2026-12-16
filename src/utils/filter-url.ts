/** Only own the supplied keys. Keep anchors, unrelated parameters and Swup's history index. */
export function replaceFilters(values: Record<string, string>): void {
	const dest = new URL(location.href);
	for (const [key, value] of Object.entries(values)) {
		if (value) dest.searchParams.set(key, value);
		else dest.searchParams.delete(key);
	}
	if (dest.href === location.href) return;

	const state = history.state;
	const url = dest.pathname + dest.search + dest.hash;
	history.replaceState(
		state?.source === "swup" ? { ...state, url } : state,
		"",
		dest,
	);
}
