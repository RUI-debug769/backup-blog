(() => {
	const BOUND_KEY = "codeCopyBound";

	function readCode(button) {
		const code = button.closest(".frame")?.querySelector("pre code");
		return Array.from(code?.querySelectorAll(".code:not(summary *)") ?? [])
			.map((line) => line.textContent)
			.map((text) => (text === "\n" ? "" : text))
			.join("\n");
	}

	function initCodeCopyButtons() {
		if (typeof document === "undefined") return;
		if (document.documentElement.dataset[BOUND_KEY] === "true") return;
		document.documentElement.dataset[BOUND_KEY] = "true";

		document.addEventListener("click", async (event) => {
			const target = event.target;
			if (!(target instanceof Element)) return;
			const button = target.closest(".copy-btn");
			if (
				!button ||
				document.documentElement.matches(
					'[data-reader-disabled~="markdown.copy"]',
				)
			)
				return;

			try {
				await navigator.clipboard.writeText(readCode(button));
				button.classList.add("success");
				button.dispatchEvent(new Event("copy:success", { bubbles: true }));

				const previousTimeout = Number(button.dataset.timeoutId);
				if (Number.isFinite(previousTimeout))
					window.clearTimeout(previousTimeout);
				const timeoutId = window.setTimeout(() => {
					button.classList.remove("success");
					delete button.dataset.timeoutId;
				}, 1000);
				button.dataset.timeoutId = String(timeoutId);
			} catch {
				button.dispatchEvent(new Event("copy:failure", { bubbles: true }));
			}
		});
	}

	initCodeCopyButtons();
})();
