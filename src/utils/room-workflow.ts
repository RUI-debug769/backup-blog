import {
	CanvasTexture,
	type Group,
	SRGBColorSpace,
	type Texture,
	type WebGLRenderer,
} from "three";
import { type CharacterView, roomCharacterPreview } from "./room-acg-model";

export const screenSize = { width: 896, height: 512 };
export const characterWindow = { x: 42, y: 101, width: 610, height: 320 };

const stages = [
	{ name: "BLOCKOUT", color: "#e8bf7b", view: "clay" },
	{ name: "TOPOLOGY", color: "#93d4ba", view: "topology" },
	{ name: "UV / MAPS", color: "#b6c9e1", view: "material" },
	{ name: "SHADING", color: "#ecc69a", view: "material" },
	{ name: "EXPORT", color: "#a8d5a1", view: "material" },
] as const;

const viewportLabel: Record<CharacterView, string> = {
	clay: "CLAY PREVIEW",
	topology: "WIREFRAME",
	material: "MATERIAL VIEW",
};

const steps = [
	[0, "$ make preview MODEL=atelier-seated"],
	[0, "[mesh] load seated turnaround"],
	[0, "[mesh] inspect silhouette"],
	[0, "[mesh] align seat and grounded shoe"],
	[1, "[topo] simplify preview mesh"],
	[1, "[topo] preserve fringe silhouette"],
	[1, "[topo] check face normals"],
	[1, "[topo] manifold check    OK"],
	[2, "[uv] pack face / hair islands"],
	[2, "[uv] load material maps"],
	[2, "[uv] inspect jacket pleats"],
	[3, "[shade] inspect earcups and trim"],
	[3, "[shade] check skin and fabric"],
	[3, "[shade] light the viewport"],
	[3, "[shade] orbit preview   READY"],
	[4, "[export] embed textures"],
	[4, "[export] target: atelier-seated.glb"],
	[4, "[export] demo pass complete."],
] as const;

function screenCanvas() {
	const canvas = document.createElement("canvas");
	canvas.width = screenSize.width;
	canvas.height = screenSize.height;
	const context = canvas.getContext("2d");
	if (!context) throw new Error("Display textures require Canvas 2D");
	const texture = new CanvasTexture(canvas);
	texture.colorSpace = SRGBColorSpace;
	texture.anisotropy = 4;
	return {
		context,
		texture,
		setScale(scale: number) {
			texture.dispose();
			canvas.width = screenSize.width * scale;
			canvas.height = screenSize.height * scale;
			context.setTransform(scale, 0, 0, scale, 0, 0);
		},
	};
}

function label(
	ctx: CanvasRenderingContext2D,
	value: string,
	x: number,
	y: number,
	size: number,
	color = "#c9d3de",
) {
	ctx.fillStyle = color;
	ctx.font = `500 ${size}px system-ui, sans-serif`;
	ctx.fillText(value, x, y);
}

function mono(
	ctx: CanvasRenderingContext2D,
	value: string,
	x: number,
	y: number,
	size: number,
	color = "#c4d2de",
) {
	ctx.fillStyle = color;
	ctx.font = `500 ${size}px ui-monospace, monospace`;
	ctx.fillText(value, x, y);
}

function rect(
	ctx: CanvasRenderingContext2D,
	color: string,
	x: number,
	y: number,
	w: number,
	h: number,
) {
	ctx.fillStyle = color;
	ctx.fillRect(x, y, w, h);
}

function titleBar(
	ctx: CanvasRenderingContext2D,
	title: string,
	accent: string,
) {
	const { width } = screenSize;
	rect(ctx, "#171c26", 0, 0, width, 39);
	rect(ctx, accent, 14, 12, 15, 15);
	label(ctx, title, 41, 27, 19, "#e0e7f0");
	ctx.strokeStyle = "#a2aec0";
	ctx.lineWidth = 1.5;
	ctx.beginPath();
	ctx.moveTo(width - 99, 21);
	ctx.lineTo(width - 87, 21);
	ctx.rect(width - 62, 15, 11, 11);
	ctx.moveTo(width - 27, 15);
	ctx.lineTo(width - 17, 25);
	ctx.moveTo(width - 17, 15);
	ctx.lineTo(width - 27, 25);
	ctx.stroke();
}

function terminal(
	ctx: CanvasRenderingContext2D,
	cursor: boolean,
	step: number,
) {
	const { width, height } = screenSize;
	rect(ctx, "#111723", 0, 0, width, height);
	titleBar(ctx, "mur@atelier  —  Terminal", "#6bbb9e");
	rect(ctx, "#20273a", 0, 39, width, 38);
	rect(ctx, "#35435a", 12, 44, 204, 32);
	label(ctx, "zsh   ~/atelier", 22, 66, 19);
	label(ctx, "build.log", 236, 66, 18, "#8da0b4");
	label(ctx, "+", width - 42, 64, 24, "#a4bacb");
	mono(
		ctx,
		"mur@atelier:~/atelier$  make preview MODEL=atelier-seated",
		22,
		112,
		20,
		"#a7d4ad",
	);

	for (let row = 0; row < 9; row++) {
		const index = (step - 8 + row + steps.length) % steps.length;
		const [stage, value] = steps[index];
		const y = 147 + row * 31;
		if (row === 8) rect(ctx, "#243144", 12, y - 21, width - 38, 26);
		mono(ctx, String(index + 1).padStart(2, "0"), 23, y, 19, "#71839a");
		mono(ctx, value, 76, y, 22, row === 8 ? stages[stage].color : "#cad5e2");
	}
	rect(ctx, "#354252", width - 13, 292, 5, 108);
	mono(ctx, "mur@atelier:~/atelier$", 22, 452, 20, "#a7d4ad");
	if (cursor) rect(ctx, "#a7d4ad", 291, 433, 11, 23);
	rect(ctx, "#20273a", 0, 479, width, 33);
	label(ctx, "Local shell   /   UTF-8", 17, 502, 17, "#aabdd2");
	label(ctx, "pty 03", width - 83, 502, 17, "#aabdd2");
}

function editor(
	ctx: CanvasRenderingContext2D,
	clock: number,
	step: number,
	triangles: number,
	failed: boolean,
) {
	const { width, height } = screenSize;
	const stage = stages[steps[step][0]];
	const { x, y, width: w, height: h } = characterWindow;
	rect(ctx, "#252a33", 0, 0, width, height);
	titleBar(ctx, "atelier-seated.blend  —  3D Workspace", "#e7a259");
	rect(ctx, "#323944", 0, 39, width, 30);
	label(ctx, "File    Edit    Render    Window    Help", 14, 60, 17);
	rect(ctx, "#49586c", 281, 42, 81, 25);
	label(ctx, "Layout", 298, 60, 16);
	label(ctx, "Modeling   UV Editing   Shading   Animation", 372, 60, 16);
	rect(ctx, "#303741", 0, 71, 653, 30);
	label(
		ctx,
		"Object Mode    ▾     View    Select    Add    Object",
		13,
		92,
		17,
	);
	rect(ctx, "#252a32", 0, y, 42, h);
	for (let i = 0; i < 6; i++) {
		const top = y + 14 + i * 40;
		rect(ctx, i ? "#353d47" : "#497093", 7, top, 26, 26);
		label(ctx, ["↖", "✥", "↻", "□", "∟", "◉"][i], 12, top + 20, 19, "#dce7ee");
	}
	ctx.clearRect(x, y, w, h);
	const view = triangles
		? viewportLabel[stage.view]
		: failed
			? "MODEL UNAVAILABLE"
			: "LOADING MODEL";
	mono(ctx, view, 55, 126, 17, "#d2dce9");
	mono(ctx, "User Perspective", 55, 149, 15, "#c0c9d4");
	rect(ctx, "#3b434d", 653, 71, 243, 29);
	label(ctx, "Scene Collection", 669, 91, 17, "#d4ddea");
	rect(ctx, "#272d37", 653, 100, 243, 121);
	for (const [i, entry] of [
		"▾   Collection",
		"•   atelier-seated",
		"•   Key Light",
		"•   Camera",
	].entries()) {
		const row = 105 + i * 27;
		if (i === 1) rect(ctx, "#365578", 655, row, 239, 24);
		label(ctx, entry, i ? 680 : 664, row + 17, 17, "#cfdaea");
	}
	rect(ctx, "#3b434d", 653, 222, 243, 31);
	label(ctx, "Object Properties", 666, 244, 17);
	label(ctx, "Transform", 667, 278, 16, "#e2e9f0");
	for (const [i, field] of ["Location", "Rotation", "Scale"].entries()) {
		const row = 289 + i * 28;
		rect(ctx, "#343d4a", 659, row, 231, 24);
		label(ctx, field, 666, row + 17, 15);
		mono(ctx, i === 2 ? "1.000" : "0.000", 808, row + 17, 14);
	}
	mono(
		ctx,
		triangles ? `${triangles.toLocaleString("en-US")} TRIS` : "—",
		668,
		404,
		17,
		"#9caeaf",
	);

	rect(ctx, "#29313d", 0, 423, width, 53);
	for (let i = 0; i <= 12; i++) {
		const tick = 39 + i * 64;
		rect(ctx, "#6d7988", tick, 443, 1, 9);
		mono(ctx, String(i * 20), tick - 5, 468, 13, "#b7c2cf");
	}
	const activeFrame = Math.floor(clock * 24) % 241;
	rect(ctx, "#5fb1f1", 39 + activeFrame * 3.2, 430, 3, 44);
	rect(ctx, "#151b26", 0, 477, width, 35);
	label(
		ctx,
		`Frame ${activeFrame}     •     ${stage.name}`,
		16,
		500,
		18,
		"#bac7d4",
	);
	mono(
		ctx,
		`${String(step + 1).padStart(2, "0")} / ${steps.length}`,
		758,
		500,
		18,
		stage.color,
	);
}

function telemetry(ctx: CanvasRenderingContext2D, time: number) {
	const { width, height } = screenSize;
	rect(ctx, "#111722", 0, 0, width, height);
	titleBar(ctx, "Cluster Overview  —  Browser", "#61aedf");
	rect(ctx, "#222b3b", 0, 39, width, 38);
	rect(ctx, "#373f51", 109, 44, 691, 29);
	label(ctx, "‹    ›    ⟳", 16, 67, 21);
	mono(ctx, "atelier.local  /  dashboard  /  nodes", 128, 66, 17, "#c5d1e1");
	rect(ctx, "#1a2130", 0, 77, 166, 435);
	for (const [i, entry] of [
		"Overview",
		"Nodes",
		"GPU",
		"Network",
		"Alerts",
	].entries()) {
		const y = 110 + i * 48;
		if (i === 1) rect(ctx, "#263e58", 8, y - 22, 148, 35);
		label(ctx, entry, 20, y, 20, "#b4c6d9");
	}
	label(ctx, "Node overview", 185, 118, 26, "#e0ebf6");
	label(ctx, "Last 15 minutes", 696, 117, 18, "#9bb2cb");
	for (const [i, name] of [
		"GPU 0 load",
		"GPU 1 load",
		"VRAM usage",
		"Network RX",
	].entries()) {
		const x = 183 + (i % 2) * 350;
		const y = 133 + Math.floor(i / 2) * 175;
		rect(ctx, "#1b2534", x, y, 337, 163);
		label(ctx, name, x + 12, y + 26, 19);
		const level = Math.sin(time * 0.35 + i);
		const reading =
			i < 2
				? `${Math.round(60 + 22 * level)}%`
				: i === 2
					? `${(17.6 + level * 1.7).toFixed(1)} GB`
					: `${Math.round(430 + 80 * level)} Mb/s`;
		mono(ctx, reading, x + 218, y + 27, 18, "#78d9ee");
		for (let grid = 0; grid < 4; grid++)
			rect(ctx, "#354451", x + 12, y + 46 + grid * 29, 312, 1);
		ctx.beginPath();
		for (let tick = 0; tick <= 50; tick++) {
			const px = x + 12 + tick * 6.24;
			const py =
				y +
				88 +
				15 * Math.sin(tick * 0.28 + time * (i + 1)) +
				6 * Math.sin(tick * 0.79 + i);
			if (tick === 0) ctx.moveTo(px, py);
			else ctx.lineTo(px, py);
		}
		ctx.strokeStyle = i % 2 ? "#71a9f1" : "#5ad2bc";
		ctx.lineWidth = 3;
		ctx.stroke();
	}
}

function renderQueue(ctx: CanvasRenderingContext2D, step: number) {
	const { width, height } = screenSize;
	rect(ctx, "#182133", 0, 0, width, height);
	titleBar(ctx, "Render Manager  —  Atelier", "#a98ad8");
	rect(ctx, "#2c3950", 0, 39, width, 40);
	label(ctx, "Jobs    /    Nodes    /    Activity", 17, 66, 20);
	label(ctx, "All jobs   ▾", 738, 67, 17, "#bccbe0");
	const columns = [
		["Job", 28],
		["Worker", 389],
		["State", 557],
		["Progress", 732],
	] as const;
	rect(ctx, "#30405a", 12, 99, width - 24, 43);
	for (const [value, x] of columns) label(ctx, value, x, 126, 21);
	for (const [i, task] of [
		"atelier / contour",
		"atelier / lighting",
		"atelier / composite",
		"atelier / export",
	].entries()) {
		const row = 144 + i * 72;
		rect(ctx, i % 2 ? "#202d43" : "#26354b", 12, row, width - 24, 70);
		const progress = Math.max(0, Math.min(1, (step + 1 - i * 4) / 8));
		const accent =
			progress >= 1 ? "#6ed4a5" : progress > 0 ? "#78b9fa" : "#a0a8ba";
		label(ctx, task, 28, row + 42, 22, "#d2e1f1");
		mono(
			ctx,
			progress ? `gpu-${String(i + 1).padStart(2, "0")}` : "—",
			389,
			row + 41,
			21,
		);
		label(
			ctx,
			progress >= 1 ? "Done" : progress > 0 ? "Running" : "Waiting",
			558,
			row + 42,
			20,
			accent,
		);
		rect(ctx, "#465473", 732, row + 28, 129, 12);
		rect(ctx, accent, 732, row + 28, 129 * progress, 12);
	}
	rect(ctx, "#101827", 0, 470, width, 42);
	label(ctx, "Local queue   •   4 jobs", 18, 497, 18, "#b1c1d9");
}

export function roomWorkflow(renderer: WebGLRenderer): {
	terminal: CanvasTexture<HTMLCanvasElement>;
	editor: CanvasTexture<HTMLCanvasElement>;
	telemetry: CanvasTexture<HTMLCanvasElement>;
	jobs: CanvasTexture<HTMLCanvasElement>;
	character: Texture;
	setCharacter(model: Group): void;
	modelFailed(): void;
	render(clock: number, reduced: boolean, economical: boolean): void;
	refresh(): void;
	dispose(): void;
} {
	const left = screenCanvas();
	const right = screenCanvas();
	const charts = screenCanvas();
	const queue = screenCanvas();
	const displays = [left, right, charts, queue];
	const character = roomCharacterPreview(488, 256);
	let previousStep = -1;
	let previousCursor = false;
	let previousEditor = -1;
	let previousCharts = -1;
	let previousPreview = -1;
	let previousView: CharacterView | undefined;
	let compact = false;
	let failed = false;

	function refresh() {
		previousStep = previousEditor = previousCharts = previousPreview = -1;
		previousView = undefined;
	}

	return {
		terminal: left.texture,
		editor: right.texture,
		telemetry: charts.texture,
		jobs: queue.texture,
		character: character.texture,
		setCharacter(model: Group) {
			character.setModel(model);
			previousEditor = previousPreview = -1;
		},
		modelFailed() {
			failed = true;
			previousEditor = -1;
		},
		render(clock: number, reduced: boolean, economical: boolean) {
			if (economical !== compact) {
				compact = economical;
				for (const display of displays) display.setScale(compact ? 0.75 : 1);
				refresh();
			}
			const time = reduced ? 9.55 : clock + 8.95;
			const step = Math.floor(time / 0.72) % steps.length;
			const cursor = time % 0.86 < 0.56;
			const editorFrame = Math.floor(time * (compact ? 5 : 10));
			const chartsFrame = Math.floor(time * (compact ? 3 : 6));
			const previewFrame = Math.floor(time * (compact ? 4 : 8));
			const view = stages[steps[step][0]].view;
			if (step !== previousStep || cursor !== previousCursor) {
				terminal(left.context, cursor, step);
				left.texture.needsUpdate = true;
				previousCursor = cursor;
			}
			if (step !== previousStep || editorFrame !== previousEditor) {
				editor(right.context, time, step, character.triangles, failed);
				right.texture.needsUpdate = true;
				previousEditor = editorFrame;
			}
			if (chartsFrame !== previousCharts) {
				telemetry(charts.context, time);
				charts.texture.needsUpdate = true;
				previousCharts = chartsFrame;
			}
			if (step !== previousStep) {
				renderQueue(queue.context, step);
				queue.texture.needsUpdate = true;
				previousStep = step;
			}
			if (previewFrame !== previousPreview || view !== previousView) {
				character.render(renderer, time, view, economical);
				previousPreview = previewFrame;
				previousView = view;
			}
		},
		refresh,
		dispose() {
			for (const { texture } of displays) texture.dispose();
			character.dispose();
		},
	};
}
