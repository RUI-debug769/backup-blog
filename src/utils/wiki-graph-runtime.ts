/**
 * wiki-graph-runtime：canvas 力导向双链关系图。
 * 斥力 + 弹簧 + 向心力 + 阻尼，支持拖拽、hover 提示、点击跳转。
 * prefers-reduced-motion：跳过动画，只做一次性布局。
 */
interface GraphNode {
	id: string;
	title: string;
	url: string;
	kind: "thinking" | "post";
	school: string;
}
interface GraphData {
	nodes: GraphNode[];
	edges: Array<[string, string]>;
	broken: number;
}

interface SimNode extends GraphNode {
	x: number;
	y: number;
	vx: number;
	vy: number;
	r: number;
}

const KIND_COLOR: Record<string, string> = {
	thinking: "#8b9bff",
	post: "#4fd1c5",
};

// Keep the original pointer target and force simulation when a browser
// allocates a canvas but cannot read or paint its backing surface.
function createVectorLayer(canvas: HTMLCanvasElement, count: number) {
	const ns = "http://www.w3.org/2000/svg";
	const layer = document.createElementNS(ns, "svg");
	layer.setAttribute("aria-hidden", "true");
	layer.style.cssText =
		"position:absolute;inset:0;width:100%;height:100%;pointer-events:none";
	const lines = document.createElementNS(ns, "path");
	lines.setAttribute("fill", "none");
	lines.setAttribute("stroke", "rgba(139,155,255,0.16)");
	layer.append(lines);
	const dots = Array.from({ length: count }, () => {
		const dot = document.createElementNS(ns, "circle");
		layer.append(dot);
		return dot;
	});
	canvas.after(layer);
	return {
		remove: () => layer.remove(),
		draw(
			nodes: SimNode[],
			edges: [SimNode, SimNode][],
			hovered: SimNode | null,
		) {
			lines.setAttribute(
				"d",
				edges
					.map(
						([a, b]) =>
							`M${a.x.toFixed(1)} ${a.y.toFixed(1)}L${b.x.toFixed(1)} ${b.y.toFixed(1)}`,
					)
					.join(""),
			);
			nodes.forEach((node, i) => {
				const color = KIND_COLOR[node.kind] ?? "#8b9bff";
				const dot = dots[i];
				dot.setAttribute("cx", String(node.x));
				dot.setAttribute("cy", String(node.y));
				dot.setAttribute("r", String(node.r));
				dot.setAttribute("fill", node === hovered ? "white" : color);
				dot.setAttribute("stroke", node === hovered ? color : "none");
			});
		},
	};
}

export function initWikiGraph(
	canvas: HTMLCanvasElement,
	data: GraphData,
): (() => void) | undefined {
	if (!canvas || !data?.nodes?.length) return;
	let ctx = canvas.getContext("2d");
	let vector: ReturnType<typeof createVectorLayer> | undefined;

	const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
	const tip = document.getElementById("graph-tip") as HTMLElement | null;

	let W = 0;
	let H = 0;
	let dpr = 1;
	const sim: SimNode[] = [];
	const index = new Map<string, SimNode>();
	let hovered: SimNode | null = null;
	let dragging: SimNode | null = null;
	let dragMoved = false;

	const edges: [SimNode, SimNode][] = [];
	const degrees = new Map<string, number>();
	for (const [a, b] of data.edges) {
		degrees.set(a, (degrees.get(a) ?? 0) + 1);
		if (a !== b) degrees.set(b, (degrees.get(b) ?? 0) + 1);
	}

	function layoutInit() {
		const n = data.nodes.length;

		sim.length = 0;
		index.clear();
		const R = Math.min(W, H) * 0.36;
		data.nodes.forEach((d, i) => {
			const angle = (i / n) * Math.PI * 2 + (i % 7) * 0.13;
			const rr = R * (0.55 + ((i * 37) % 100) / 220);
			const node: SimNode = {
				...d,
				x: W / 2 + Math.cos(angle) * rr,
				y: H / 2 + Math.sin(angle) * rr,
				vx: 0,
				vy: 0,
				r: 3.5 + Math.min(6, (degrees.get(d.id) ?? 0) * 1.1),
			};
			sim.push(node);
			index.set(d.id, node);
		});
		edges.length = 0;
		for (const [a, b] of data.edges) {
			const na = index.get(a);
			const nb = index.get(b);
			if (na && nb) edges.push([na, nb]);
		}
	}

	function resize() {
		const rect = canvas.getBoundingClientRect();
		dpr = Math.min(window.devicePixelRatio || 1, 1.5);
		W = Math.max(320, Math.floor(rect.width));
		H = Math.max(240, Math.floor(rect.height));
		canvas.width = W * dpr;
		canvas.height = H * dpr;
		if (ctx) {
			try {
				ctx.fillRect(0, 0, 1, 1);
				if (!ctx.getImageData(0, 0, 1, 1).data[3]) ctx = null;
				else ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
			} catch {
				ctx = null;
			}
		}
		if (!ctx && !vector) vector = createVectorLayer(canvas, data.nodes.length);
		layoutInit();
	}

	let raf = 0;
	let remainingSteps = 360;
	function step() {
		let movement = 0;
		const cx = W / 2;
		const cy = H / 2;
		// 斥力
		for (let i = 0; i < sim.length; i++) {
			const a = sim[i];
			for (let j = i + 1; j < sim.length; j++) {
				const b = sim[j];
				let dx = b.x - a.x;
				let dy = b.y - a.y;
				let d2 = dx * dx + dy * dy;
				if (d2 < 1) {
					dx = Math.random() - 0.5;
					dy = Math.random() - 0.5;
					d2 = 1;
				}
				const d = Math.sqrt(d2);
				const f = 900 / d2;
				const fx = (dx / d) * f;
				const fy = (dy / d) * f;
				a.vx -= fx;
				a.vy -= fy;
				b.vx += fx;
				b.vy += fy;
			}
		}
		// 弹簧
		for (const [a, b] of edges) {
			const dx = b.x - a.x;
			const dy = b.y - a.y;
			const d = Math.hypot(dx, dy) || 1;
			const f = (d - 92) * 0.012;
			const fx = (dx / d) * f;
			const fy = (dy / d) * f;
			a.vx += fx;
			a.vy += fy;
			b.vx -= fx;
			b.vy -= fy;
		}
		// 向心 + 阻尼
		for (const n of sim) {
			n.vx += (cx - n.x) * 0.0025;
			n.vy += (cy - n.y) * 0.0025;
			if (n === dragging) {
				n.vx = 0;
				n.vy = 0;
				continue;
			}
			n.vx *= 0.86;
			n.vy *= 0.86;
			const oldX = n.x;
			const oldY = n.y;
			n.x += n.vx;
			n.y += n.vy;
			const m = n.r + 6;
			n.x = Math.max(m, Math.min(W - m, n.x));
			n.y = Math.max(m, Math.min(H - m, n.y));
			movement = Math.max(movement, Math.hypot(n.x - oldX, n.y - oldY));
		}
		return movement;
	}

	function draw() {
		if (!ctx) {
			vector?.draw(sim, edges, hovered);
			return;
		}
		ctx.clearRect(0, 0, W, H);
		// 边
		ctx.strokeStyle = "rgba(139, 155, 255, 0.16)";
		ctx.lineWidth = 1;
		for (const [a, b] of edges) {
			ctx.beginPath();
			ctx.moveTo(a.x, a.y);
			ctx.lineTo(b.x, b.y);
			ctx.stroke();
		}
		// 节点
		for (const n of sim) {
			const c = KIND_COLOR[n.kind] ?? "#8b9bff";
			ctx.beginPath();
			ctx.arc(n.x, n.y, n.r, 0, Math.PI * 2);
			ctx.fillStyle = n === hovered ? "#ffffff" : c;
			ctx.fill();
			if (n === hovered) {
				ctx.strokeStyle = c;
				ctx.lineWidth = 1.5;
				ctx.stroke();
			}
		}
	}

	function loop() {
		raf = 0;
		if (!visible || document.hidden) return;
		const movement = step();
		draw();
		if (--remainingSteps > 0 && movement > 0.1) wake();
	}

	let visible = true;
	function wake() {
		if (!raf && visible && !document.hidden && !reduced)
			raf = requestAnimationFrame(loop);
	}
	let start = { x: 0, y: 0 };
	function hit(x: number, y: number): SimNode | null {
		let best: SimNode | null = null;
		let bestD = 18;
		for (const n of sim) {
			const d = Math.hypot(n.x - x, n.y - y);
			if (d < Math.max(bestD, n.r + 6)) {
				bestD = d;
				best = n;
			}
		}
		return best;
	}

	function pos(e: PointerEvent) {
		const r = canvas.getBoundingClientRect();
		return { x: e.clientX - r.left, y: e.clientY - r.top };
	}

	canvas.addEventListener("pointermove", (e) => {
		const { x, y } = pos(e);
		if (dragging) {
			if (!dragMoved && Math.hypot(x - start.x, y - start.y) < 7) return;
			remainingSteps = 360;
			wake();
			dragging.x = x;
			dragging.y = y;
			dragMoved = true;
			draw();
			return;
		}
		const h = hit(x, y);
		if (h !== hovered) {
			hovered = h;
			if (tip) {
				if (h) {
					tip.hidden = false;
					tip.textContent = h.title;
					tip.style.left = `${h.x}px`;
					tip.style.top = `${h.y}px`;
				} else tip.hidden = true;
			}
			draw();
		}
	});
	canvas.addEventListener("pointerdown", (e) => {
		const { x, y } = pos(e);
		start = { x, y };
		dragging = hit(x, y);
		dragMoved = false;
		if (dragging) canvas.setPointerCapture(e.pointerId);
	});
	canvas.addEventListener("pointerup", () => {
		const target = dragging;
		const moved = dragMoved;
		dragging = null;
		dragMoved = false;
		if (target && !moved) window.location.href = target.url;
	});
	canvas.addEventListener("pointercancel", () => {
		dragging = null;
		dragMoved = false;
	});
	canvas.addEventListener("pointerleave", () => {
		hovered = null;
		if (tip) tip.hidden = true;
		draw();
	});

	const resizeObserver = new ResizeObserver(() => {
		resize();
		remainingSteps = 360;
		if (reduced) for (let i = 0; i < 160; i++) step();
		draw();
		wake();
	});
	resizeObserver.observe(canvas);
	const observer = new IntersectionObserver(([entry]) => {
		visible = entry.isIntersecting;
		wake();
	});
	observer.observe(canvas);
	document.addEventListener("visibilitychange", wake);
	return () => {
		cancelAnimationFrame(raf);
		vector?.remove();
		observer.disconnect();
		resizeObserver.disconnect();
		document.removeEventListener("visibilitychange", wake);
	};
}
