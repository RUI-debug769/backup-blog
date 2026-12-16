import { replaceFilters } from "./filter-url";

const batchSize = 36;

export function setupBooksFilter(): void {
	const grid = document.querySelector<HTMLElement>("#books-grid");
	const search = document.querySelector<HTMLInputElement>("#books-search");
	const more = document.querySelector<HTMLButtonElement>("#books-more");
	if (!grid || !search || !more) return;
	const chips = Array.from(
		document.querySelectorAll<HTMLButtonElement>(".books-chip"),
	);
	const cards = Array.from(
		grid.querySelectorAll<HTMLElement>(".book-card"),
		(card) => ({
			card,
			status: card.dataset.status,
			genres: card.dataset.genres?.split("|"),
			text: card.dataset.search,
		}),
	);
	const count = document.querySelector<HTMLOutputElement>("#books-matches");
	const empty = document.getElementById("books-empty");
	if (!count || !empty) return;
	const countLabel = count.dataset.label ?? "{count}";
	const singleLabel = count.dataset.labelOne ?? countLabel;
	const address = new URL(location.href);
	// An early tap or an explicit clear takes precedence over a shared URL.
	const filter = (kind: string) => {
		const options = chips.filter((chip) => chip.dataset.kind === kind);
		const row = options[0]?.parentElement;
		const selected = row?.dataset.selection ?? address.searchParams.get(kind);
		if (row) row.dataset.ready = "true";
		return (
			options.find((chip) => chip.dataset.filter === selected)?.dataset
				.filter ?? "all"
		);
	};
	if (!search.value && !search.dataset.edited)
		search.value = address.searchParams.get("q") ?? "";
	const state = {
		status: filter("status"),
		genre: filter("genre"),
		q: search.value,
	};
	let matches = cards;
	let shown = 0;

	const appendBatch = (limit: number) => {
		grid.append(...matches.slice(shown, limit).map((item) => item.card));
		shown = Math.min(limit, matches.length);
		more.hidden = shown >= matches.length;
	};

	const apply = (updateChips: boolean) => {
		const query = state.q.trim().toLowerCase();
		matches = cards.filter(
			({ status, genres, text }) =>
				(state.status === "all" || status === state.status) &&
				(state.genre === "all" || genres?.includes(state.genre)) &&
				(!query || text?.includes(query)),
		);
		if (updateChips) {
			for (const chip of chips) {
				const active =
					state[chip.dataset.kind === "genre" ? "genre" : "status"] ===
					chip.dataset.filter;
				chip.classList.toggle("is-active", active);
				chip.setAttribute("aria-pressed", String(active));
			}
		}
		const hash = location.hash;
		let anchorIndex = -1;
		if (hash) {
			try {
				const id = decodeURIComponent(hash.slice(1));
				anchorIndex = matches.findIndex(({ card }) => card.id === id);
			} catch {
				// A malformed fragment cannot select a book.
			}
		}
		shown = Math.min(matches.length, Math.max(batchSize, anchorIndex + 1));
		const visible = matches.slice(0, shown);
		// Preserve decoded covers and focus when a query leaves the first page unchanged.
		if (
			grid.childElementCount !== shown ||
			visible.some(({ card }, i) => grid.children[i] !== card)
		) {
			grid.replaceChildren(...visible.map((item) => item.card));
		}
		more.hidden = shown >= matches.length;
		empty.hidden = matches.length > 0;
		const label = matches.length === 1 ? singleLabel : countLabel;
		count.textContent = label.replace("{count}", String(matches.length));
		replaceFilters({
			status: state.status === "all" ? "" : state.status,
			genre: state.genre === "all" ? "" : state.genre,
			q: state.q,
		});
	};

	apply(true);
	more.addEventListener("click", () => {
		const first = matches[shown]?.card;
		appendBatch(shown + batchSize);
		first?.querySelector<HTMLAnchorElement>("a")?.focus();
	});
	for (const chip of chips) {
		chip.addEventListener("click", () => {
			state[chip.dataset.kind === "genre" ? "genre" : "status"] =
				chip.dataset.filter || "all";
			apply(true);
		});
	}
	search.addEventListener("input", () => {
		state.q = search.value;
		apply(false);
	});
}
