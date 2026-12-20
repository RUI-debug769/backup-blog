import { readerModuleEnabled } from "./studio-runtime";

const pending = new Map<HTMLElement, () => void>();
function cancelPending() {
	for (const [facade, cancel] of pending) {
		cancel();
		delete facade.dataset.videoPreloadBound;
	}
	pending.clear();
}
if (typeof document !== "undefined") {
	document.addEventListener("reader-modules:change", () => {
		if (!readerModuleEnabled("markdown.video-preload")) cancelPending();
	});
	document.addEventListener("swup:content:replace", cancelPending);
}

type VideoFacade = HTMLElement & { dataset: DOMStringMap };

export function bindVideoFacadePreload(
	root: ParentNode,
	selector: string,
	activate: (facade: VideoFacade) => void,
): void {
	if (!readerModuleEnabled("markdown.video-preload")) return;
	const facades = [
		...(root instanceof HTMLElement && root.matches(selector) ? [root] : []),
		...root.querySelectorAll<HTMLElement>(selector),
	];

	for (const facade of facades) {
		if (facade.dataset.videoPreload !== "auto") continue;
		if (facade.dataset.videoPreloadBound === "true") continue;
		facade.dataset.videoPreloadBound = "true";

		let cancel: () => void;
		const prepare = () => {
			if (pending.get(facade) !== cancel) return;
			pending.delete(facade);
			if (
				!facade.isConnected ||
				!readerModuleEnabled("markdown.video-preload")
			) {
				delete facade.dataset.videoPreloadBound;
				return;
			}
			activate(facade);
		};
		if ("IntersectionObserver" in window) {
			const observer = new IntersectionObserver(
				(entries) => {
					if (!entries.some((entry) => entry.isIntersecting)) return;
					observer.disconnect();
					prepare();
				},
				{ rootMargin: "240px 0px" },
			);
			cancel = () => observer.disconnect();
			observer.observe(facade);
		} else {
			const idleWindow = window as Window & {
				requestIdleCallback?: (
					callback: IdleRequestCallback,
					options?: IdleRequestOptions,
				) => number;
			};
			if (idleWindow.requestIdleCallback) {
				const handle = idleWindow.requestIdleCallback(prepare, {
					timeout: 1500,
				});
				cancel = () => window.cancelIdleCallback?.(handle);
			} else {
				const handle = setTimeout(prepare, 0);
				cancel = () => clearTimeout(handle);
			}
		}
		pending.set(facade, cancel);
	}
}
