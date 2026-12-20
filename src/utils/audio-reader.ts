const AUDIO_READER_SELECTOR = "[data-audio-reader]";
let bindings = new AbortController();
let boundReaders = new WeakSet<HTMLElement>();

function setState(
	reader: HTMLElement,
	toggle: HTMLButtonElement,
	state: "paused" | "playing" | "error",
): void {
	reader.dataset.audioReaderState = state;
	toggle.setAttribute("aria-pressed", String(state === "playing"));
}

function wire(reader: HTMLElement): void {
	if (boundReaders.has(reader)) return;
	const audio = reader.querySelector<HTMLAudioElement>(
		"[data-audio-reader-media]",
	);
	const toggle = reader.querySelector<HTMLButtonElement>(
		"[data-audio-reader-toggle]",
	);
	if (!audio || !toggle) return;
	boundReaders.add(reader);
	const { signal } = bindings;

	audio.addEventListener("play", () => setState(reader, toggle, "playing"), {
		signal,
	});
	audio.addEventListener("pause", () => setState(reader, toggle, "paused"), {
		signal,
	});
	audio.addEventListener("ended", () => setState(reader, toggle, "paused"), {
		signal,
	});
	audio.addEventListener("error", () => setState(reader, toggle, "error"), {
		signal,
	});
	const togglePlayback = () => {
		if (audio.paused) {
			void audio.play().catch(() => {
				if (!signal.aborted) setState(reader, toggle, "error");
			});
			return;
		}
		audio.pause();
	};
	toggle.addEventListener(
		"click",
		() => {
			togglePlayback();
		},
		{ signal },
	);
}

/** Adds idempotent playback controls to compact audio reader markup. */
export function initAudioReaders(container: ParentNode = document): void {
	if (typeof document === "undefined") return;
	container.querySelectorAll<HTMLElement>(AUDIO_READER_SELECTOR).forEach(wire);
}

export function dispose() {
	bindings.abort();
	bindings = new AbortController();
	boundReaders = new WeakSet();
	for (const reader of document.querySelectorAll<HTMLElement>(
		AUDIO_READER_SELECTOR,
	)) {
		reader
			.querySelector<HTMLAudioElement>("[data-audio-reader-media]")
			?.pause();
		const toggle = reader.querySelector<HTMLButtonElement>(
			"[data-audio-reader-toggle]",
		);
		if (toggle) setState(reader, toggle, "paused");
	}
}
