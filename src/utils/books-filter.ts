const batchSize = 36;

export function setupBooksFilter() {
	const grid = document.querySelector<HTMLElement>("#books-grid");
	const search = document.querySelector<HTMLInputElement>("#books-search");
	const more = document.querySelector<HTMLButtonElement>("#books-more");
	if (!grid || !search || !more) return;
	const chips = Array.from(document.querySelectorAll<HTMLButtonElement>(".books-chip"));
	const cards = Array.from(grid.querySelectorAll<HTMLElement>(".book-card"));
	const count = document.querySelector<HTMLOutputElement>("#books-matches")!;
	const empty = document.getElementById("books-empty")!;
	const address = new URL(location.href);
	const filter = (kind: string) => chips.find(c => c.dataset.kind === kind && c.dataset.filter === address.searchParams.get(kind))?.dataset.filter ?? "all";
	const state = { status: filter("status"), genre: filter("genre"), q: address.searchParams.get("q") || "" };
	search.value = state.q;
	let matches = cards;
	let shown = 0;

	function appendBatch(limit: number) {
		grid!.append(...matches.slice(shown, limit));
		shown = Math.min(limit, matches.length);
		more!.hidden = shown >= matches.length;
	}

	function apply() {
		const query = state.q.trim().toLowerCase();
		matches = cards.filter(({dataset}) =>
			(state.status === "all" || dataset.status === state.status) &&
			(state.genre === "all" || dataset.genres?.split("|").includes(state.genre)) &&
			(!query || dataset.search?.includes(query))
		);
		for (const chip of chips) {
			const active = state[chip.dataset.kind === "genre" ? "genre" : "status"] === chip.dataset.filter;
			chip.classList.toggle("is-active", active);
			chip.setAttribute("aria-pressed", String(active));
		}
		grid!.replaceChildren();
		shown = 0;
		const anchorIndex = matches.findIndex(card => "#" + encodeURIComponent(card.id) === location.hash);
		appendBatch(Math.max(batchSize, anchorIndex + 1));
		empty.hidden = matches.length > 0;
		count.textContent = count.dataset.label!.replace("{count}", String(matches.length));
		const dest = new URL(location.href);
		for (const [key, value] of Object.entries(state)) {
			if (key === "q" ? !value : value === "all") dest.searchParams.delete(key);
			else dest.searchParams.set(key, value);
		}
		if (dest.href !== location.href) {
			const previous = history.state;
			const next = previous?.source === "swup"
				? { ...previous, url: dest.pathname + dest.search + dest.hash }
				: previous;
			history.replaceState(next, "", dest);
		}
	}

	apply();
	more.addEventListener("click", () => {
		const first = matches[shown];
		appendBatch(shown + batchSize);
		first?.querySelector<HTMLAnchorElement>("a")?.focus();
	});
	chips.forEach(chip => chip.addEventListener("click", () => {
		state[chip.dataset.kind === "genre" ? "genre" : "status"] = chip.dataset.filter || "all";
		apply();
	}));
	search.addEventListener("input", () => {
		state.q = search.value;
		apply();
	});
}
