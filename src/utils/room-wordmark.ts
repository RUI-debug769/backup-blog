import { prefersReducedMotion } from "./motion";

interface PointerSample {
	x: number;
	y: number;
	at: number;
}

interface Sweep {
	from: PointerSample;
	dx: number;
	dy: number;
	strength: number;
}

export function mountRoomWordmark(
	room: HTMLElement,
	signal: AbortSignal,
): void {
	const title = room.querySelector<HTMLElement>("[data-room-title]");
	if (!title) return;

	const letters = Array.from(
		title.querySelectorAll<HTMLElement>("[data-room-letter]"),
		(ink) => ({
			ink,
			slot: ink.parentElement as HTMLElement,
			centerX: 0,
			centerY: 0,
			x: 0,
			y: 0,
			vx: 0,
			vy: 0,
		}),
	);
	const motion = matchMedia("(prefers-reduced-motion: reduce)");
	const pending: Sweep[] = [];
	let pointer: PointerSample | undefined;
	let frame = 0;
	let previousFrame = 0;
	let needsMeasure = true;
	let radius = 78;
	let reduced = prefersReducedMotion();

	function render(now: number) {
		frame = 0;
		if (needsMeasure) {
			radius = Math.min(105, Math.max(50, title?.offsetHeight || 78));
			for (const letter of letters) {
				const bounds = letter.slot.getBoundingClientRect();
				letter.centerX = bounds.left + bounds.width / 2;
				letter.centerY = bounds.top + bounds.height / 2;
			}
			needsMeasure = false;
		}
		const dt = Math.min(
			0.035,
			previousFrame ? (now - previousFrame) / 1000 : 1 / 60,
		);
		previousFrame = now;
		const damping = Math.exp(-14 * dt);
		let active = false;

		for (const letter of letters) {
			const dx = pointer ? letter.centerX - pointer.x : radius;
			const dy = pointer ? letter.centerY - pointer.y : 0;
			const distance = Math.hypot(dx, dy);
			const influence = Math.max(0, 1 - distance / radius) ** 2;
			const scale = (15 * influence) / Math.max(10, distance);

			// Use the strongest nearby stroke this frame, including the points
			// between pointer events when a fast swipe jumps across a letter.
			let kickX = 0;
			let kickY = 0;
			let strongest = 0;
			for (const { from, dx, dy, strength } of pending) {
				const x = letter.centerX - from.x;
				const y = letter.centerY - from.y;
				const length = Math.hypot(dx, dy);
				const t = Math.min(
					1,
					Math.max(0, (x * dx + y * dy) / (length * length)),
				);
				const gap = Math.hypot(x - dx * t, y - dy * t);
				const kick = strength * Math.max(0, 1 - gap / radius) ** 2;
				if (kick > strongest) {
					strongest = kick;
					kickX = (dx / length) * kick;
					kickY = (dy / length) * kick;
				}
			}

			letter.vx =
				(letter.vx + (dx * scale - letter.x) * 240 * dt) * damping + kickX;
			letter.vy =
				(letter.vy + (dy * scale - letter.y) * 240 * dt) * damping + kickY;
			letter.vx = Math.max(-380, Math.min(380, letter.vx));
			letter.vy = Math.max(-380, Math.min(380, letter.vy));
			letter.x += letter.vx * dt;
			letter.y += letter.vy * dt;

			if (
				Math.abs(letter.x) +
					Math.abs(letter.y) +
					Math.hypot(letter.vx, letter.vy) <
				0.13
			) {
				letter.ink.style.removeProperty("transform");
				letter.ink.removeAttribute("data-moving");
				continue;
			}
			active ||=
				Math.hypot(letter.vx, letter.vy) +
					Math.hypot(dx * scale - letter.x, dy * scale - letter.y) >
				0.12;
			const skew = Math.max(
				-6,
				Math.min(6, letter.vx * 0.025 + letter.x * 0.11),
			);
			letter.ink.style.transform = `translate3d(${letter.x.toFixed(2)}px, ${letter.y.toFixed(2)}px, 0) skewX(${skew.toFixed(2)}deg)`;
			letter.ink.style.setProperty(
				"--echo-x",
				`${(letter.x * 0.43).toFixed(2)}px`,
			);
			letter.ink.style.setProperty(
				"--echo-y",
				`${(letter.y * 0.43).toFixed(2)}px`,
			);
			letter.ink.setAttribute("data-moving", "");
		}

		pending.length = 0;
		if (active) schedule();
		else previousFrame = 0;
	}

	function schedule() {
		if (!frame && !reduced && !document.hidden)
			frame = requestAnimationFrame(render);
	}

	function move(event: PointerEvent) {
		if (reduced || !event.isPrimary) return;
		const current = { x: event.clientX, y: event.clientY, at: event.timeStamp };
		if (pointer && current.at - pointer.at < 160) {
			const dx = current.x - pointer.x;
			const dy = current.y - pointer.y;
			const speed =
				(1000 * Math.hypot(dx, dy)) / Math.max(5, current.at - pointer.at);
			if (speed > 100) {
				pending.push({
					from: pointer,
					dx,
					dy,
					strength: Math.min(255, (speed - 100) * 0.19),
				});
				if (pending.length > 12) pending.shift();
			}
		}
		pointer = current;
		schedule();
	}

	function release() {
		pointer = undefined;
		schedule();
	}

	function reset() {
		cancelAnimationFrame(frame);
		frame = previousFrame = 0;
		pointer = undefined;
		pending.length = 0;
		for (const letter of letters) {
			letter.x = letter.y = letter.vx = letter.vy = 0;
			letter.ink.style.removeProperty("transform");
			letter.ink.style.removeProperty("--echo-x");
			letter.ink.style.removeProperty("--echo-y");
			letter.ink.removeAttribute("data-moving");
		}
	}

	function readMotionPreference() {
		reduced = prefersReducedMotion();
		if (reduced) reset();
	}

	room.addEventListener("pointermove", move, { passive: true, signal });
	room.addEventListener("pointerdown", move, { passive: true, signal });
	room.addEventListener("pointerleave", release, { signal });
	room.addEventListener("pointercancel", release, { signal });
	room.addEventListener(
		"pointerup",
		(event) => {
			if (event.pointerType !== "mouse") release();
		},
		{ signal },
	);
	window.addEventListener("blur", reset, { signal });
	window.addEventListener(
		"scroll",
		() => {
			needsMeasure = true;
			release();
		},
		{ passive: true, signal },
	);
	document.addEventListener(
		"visibilitychange",
		() => {
			if (document.hidden) reset();
		},
		{ signal },
	);
	motion.addEventListener("change", readMotionPreference, { signal });
	const preferences = new MutationObserver(readMotionPreference);
	preferences.observe(document.documentElement, { attributeFilter: ["class"] });
	const layout = new ResizeObserver(() => {
		needsMeasure = true;
	});
	layout.observe(room);
	layout.observe(title);
	signal.addEventListener(
		"abort",
		() => {
			reset();
			layout.disconnect();
			preferences.disconnect();
		},
		{ once: true },
	);
}
