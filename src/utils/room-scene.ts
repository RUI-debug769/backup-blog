import {
	ACESFilmicToneMapping,
	type BufferGeometry,
	CatmullRomCurve3,
	Color,
	CylinderGeometry,
	Fog,
	GridHelper,
	Group,
	InstancedMesh,
	LatheGeometry,
	LineSegments,
	type Material,
	Matrix4,
	Mesh,
	MeshBasicMaterial,
	MeshStandardMaterial,
	PCFShadowMap,
	PerspectiveCamera,
	Points,
	Scene,
	SphereGeometry,
	Texture,
	TubeGeometry,
	Vector2,
	Vector3,
	Vector4,
	WebGLRenderer,
} from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { MeshoptDecoder } from "three/addons/libs/meshopt_decoder.module.js";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { prefersReducedMotion } from "./motion";
import { deskMug, loadRoomPrint, wallPosters } from "./room-art";
import { batchRoomProp } from "./room-batching";
import { bookcases, instrument, shelvedBooks } from "./room-detail";
import { box, line, type Position, palette } from "./room-geometry";
import { godelStream } from "./room-godel";
import { fitCaseLight, fitServerCabinet } from "./room-hardware";
import {
	pendantPosition,
	type RoomSurfaces,
	roomLighting,
	roomSurfaces,
	roomSurvey,
	roomWireScan,
} from "./room-render";
import { roomWorkflow } from "./room-workflow";
import { finishWorkstationPanels, workstationPanels } from "./room-workstation";

export interface RoomScene {
	setActive(active: boolean): void;
	dispose(): void;
}

function floorAndWalls(room: Group, surfaces: RoomSurfaces) {
	const { plaster, planks } = surfaces;
	box(room, [0, -0.14, 0], [10, 0.25, 7.4], planks, palette.neon, 0.44, 0);
	box(
		room,
		[0, 2.25, -3.72],
		[10.15, 4.5, 0.1],
		plaster,
		palette.outline,
		0.34,
		0,
	);
	box(
		room,
		[-5.03, 2.25, -0.05],
		[0.1, 4.5, 7.45],
		plaster,
		palette.outline,
		0.33,
		0,
	);

	const floor = new GridHelper(10, 40, palette.neon, palette.structure);
	floor.position.y = 0.013;
	floor.scale.z = 0.74;
	floor.material.color.setHex(palette.structure);
	floor.material.opacity = 0.52;
	room.add(floor);

	const wallLines: Position[] = [];
	for (let x = -5; x <= 5; x += 0.5) {
		wallLines.push([x, 0, -3.658], [x, 4.5, -3.658]);
	}
	for (let y = 0; y <= 4.5; y += 0.5) {
		wallLines.push([-5, y, -3.656], [5, y, -3.656]);
		wallLines.push([-4.964, y, -3.65], [-4.964, y, 3.65]);
	}
	for (let z = -3.5; z <= 3.5; z += 0.5) {
		wallLines.push([-4.963, 0, z], [-4.963, 4.5, z]);
	}
	line(room, wallLines, palette.structure, 0.21);
	line(
		room,
		[
			[-4.93, 0.09, 3.68],
			[4.94, 0.09, 3.68],
			[4.94, 0.09, 3.68],
			[4.94, 0.09, -3.65],
			[4.98, 4.49, -3.64],
			[-4.97, 4.49, -3.64],
			[-4.97, 4.49, -3.64],
			[-4.97, 4.49, 3.65],
		],
		palette.neon,
		0.64,
	);

	// The ceiling and wall converge around the workstation from inside the room.
	box(
		room,
		[0, 4.58, -0.06],
		[10.15, 0.11, 7.45],
		surfaces.ceiling,
		palette.structure,
		0.4,
		0,
	);
	box(
		room,
		[5.03, 2.25, -0.05],
		[0.1, 4.5, 7.45],
		plaster,
		palette.structure,
		0.29,
		0,
	);
	const ceiling: Position[] = [];
	for (let x = -5; x <= 5; x += 0.5) {
		ceiling.push([x, 4.515, -3.67], [x, 4.515, 3.68]);
	}
	for (let z = -3.5; z <= 3.5; z += 0.5) {
		ceiling.push([-4.97, 4.515, z], [4.97, 4.515, z]);
		ceiling.push([4.969, 0, z], [4.969, 4.5, z]);
	}
	for (let y = 0.5; y < 4.5; y += 0.5) {
		ceiling.push([4.968, y, 3.67], [4.968, y, -3.65]);
	}
	line(room, ceiling, palette.structure, 0.23);

	const trim = new MeshStandardMaterial({ color: 0x323c3e, roughness: 0.86 });
	for (const [y, height] of [
		[0.095, 0.19],
		[4.42, 0.08],
	]) {
		box(
			room,
			[0, y, -3.632],
			[9.96, height, 0.063],
			trim,
			palette.structure,
			0.25,
			0.006,
		);
		box(
			room,
			[-4.936, y, 0.012],
			[0.079, height, 7.24],
			trim,
			palette.structure,
			0.25,
			0.006,
		);
	}
}

function workstation(
	room: Group,
	workflow: ReturnType<typeof roomWorkflow>,
	surfaces: RoomSurfaces,
) {
	const desk = new Group();
	desk.position.set(-0.15, 0, -1.67);
	const deskFrame = new Group();
	const keyboard = new Group();
	desk.add(deskFrame, keyboard);
	room.add(desk);

	box(
		deskFrame,
		[0, 1.38, 0],
		[5.8, 0.18, 1.65],
		surfaces.oak,
		palette.neon,
		0.76,
		0.042,
	);
	for (const x of [-2.62, 2.62]) {
		box(
			deskFrame,
			[x, 0.64, 0.02],
			[0.13, 1.26, 1.36],
			palette.furniture,
			palette.outline,
			0.63,
		);
	}
	line(
		deskFrame,
		[
			[-2.85, 1.32, 0.835],
			[2.85, 1.32, 0.835],
		],
		palette.neon,
		0.86,
	);
	box(deskFrame, [2.4, 0.87, 0.21], [0.69, 0.43, 0.86], palette.shadow);
	line(
		deskFrame,
		[
			[2.18, 0.95, 0.648],
			[2.62, 0.95, 0.648],
		],
		palette.signal,
		0.72,
	);

	const panels = workstationPanels(desk, workflow);

	box(
		keyboard,
		[-0.37, 1.49, 0.43],
		[1.55, 0.065, 0.44],
		palette.shadow,
		palette.neon,
		0.52,
	);
	const keys: Position[] = [];
	for (let row = 0; row < 5; row++) {
		const z = 0.23 + row * 0.1;
		keys.push([-1.08, 1.528, z], [0.35, 1.528, z]);
	}
	for (let col = 0; col < 15; col++) {
		const x = -1.08 + col * 0.102;
		keys.push([x, 1.528, 0.23], [x, 1.528, 0.63]);
	}
	line(keyboard, keys, palette.signal, 0.67);
	const keycaps = new InstancedMesh(
		new RoundedBoxGeometry(0.084, 0.026, 0.067, 1, 0.007),
		new MeshStandardMaterial({ color: 0xa7a28a, roughness: 0.53 }),
		60,
	);
	const keyTransform = new Matrix4();
	for (let i = 0; i < keycaps.count; i++) {
		keyTransform.makeTranslation(
			-1.04 + (i % 15) * 0.096,
			1.531,
			0.27 + Math.floor(i / 15) * 0.091,
		);
		keycaps.setMatrixAt(i, keyTransform);
	}
	keycaps.castShadow = keycaps.receiveShadow = true;
	keyboard.add(keycaps);
	const mouseFrame = box(
		desk,
		[0.34, 1.484, 0.618],
		[0.31, 0.065, 0.43],
		palette.shadow,
		palette.neon,
	);

	const mug = deskMug(desk);
	line(
		desk,
		[
			[-0.96, 1.56, -0.29],
			[-0.82, 1.56, -0.66],
			[-0.82, 1.56, -0.66],
			[-0.82, 0.42, -0.66],
			[-0.82, 0.42, -0.66],
			[-0.51, 0.18, -0.68],
			[-0.51, 0.18, -0.68],
			[2.33, 0.18, -0.68],
		],
		palette.outline,
		0.42,
	);
	return { desk, deskFrame, panels, keyboard, mouseFrame, mug };
}

function workshopChair(room: Group) {
	const chair = new Group();
	chair.position.set(-0.59, 0, -0.185);
	chair.rotation.y = -0.49;
	const chairFrame = new Group();
	chair.add(chairFrame);
	room.add(chair);

	const upholstery = new MeshStandardMaterial({
		color: 0x465047,
		roughness: 0.89,
	});
	const chassis = new MeshStandardMaterial({
		color: 0x343a36,
		roughness: 0.53,
		metalness: 0.29,
	});
	const rubber = new MeshStandardMaterial({ color: 0x242a26, roughness: 0.82 });
	box(chairFrame, [0, 0.606, 0.026], [1.13, 0.14, 0.99], chassis, palette.neon);
	box(
		chairFrame,
		[0, 0.691, -0.006],
		[1.11, 0.102, 0.97],
		upholstery,
		palette.outline,
		0.56,
		0.046,
	);
	const back = box(chairFrame, [0, 1.16, 0.527], [1.05, 0.83, 0.14], chassis);
	back.rotation.x = -0.1;
	box(
		back,
		[0, -0.01, -0.078],
		[0.97, 0.75, 0.112],
		upholstery,
		palette.outline,
		0.5,
		0.045,
	);
	box(
		chairFrame,
		[0, 1.6, 0.573],
		[0.63, 0.165, 0.13],
		chassis,
		palette.outline,
		0.55,
		0.035,
	);
	box(chairFrame, [0, 0.36, 0.055], [0.145, 0.51, 0.145], chassis);

	// The raised right armrest catches the lowered forearm. The left remains
	// lower and farther out so the relaxed hand can hang beside the cushion.
	for (const [x, y, z] of [
		[-0.62, 0.98, 0.055],
		[0.5, 1.044, -0.14],
	]) {
		box(
			chairFrame,
			[x, y, z],
			[0.129, 0.086, 0.65],
			upholstery,
			palette.outline,
			0.55,
			0.023,
		);
		const height = y - 0.73;
		box(
			chairFrame,
			[x, 0.713 + height * 0.5, z + 0.205],
			[0.08, height, 0.105],
			chassis,
		);
	}
	for (let i = 0; i < 5; i++) {
		const caster = new Group();
		caster.rotation.y = (i * Math.PI * 2) / 5;
		caster.position.z = 0.055;
		chairFrame.add(caster);
		box(caster, [0, 0.132, 0.27], [0.099, 0.074, 0.55], chassis);
		const wheel = new Mesh(
			new CylinderGeometry(0.068, 0.068, 0.074, 12),
			rubber,
		);
		wheel.rotation.z = Math.PI / 2;
		wheel.position.set(0, 0.052, 0.528);
		wheel.castShadow = wheel.receiveShadow = true;
		caster.add(wheel);
	}
	return { chair, chairFrame };
}

function workshopEquipment(room: Group) {
	const [lampX, lampY, lampZ] = pendantPosition;
	const fixture = new Group();
	room.add(fixture);
	const shade = new Mesh(
		new LatheGeometry(
			[
				[0.39, 0],
				[0.44, 0],
				[0.42, 0.051],
				[0.31, 0.154],
				[0.14, 0.274],
				[0.11, 0.274],
				[0.22, 0.154],
				[0.39, 0.014],
			].map(([radius, height]) => new Vector2(radius, height)),
			36,
		),
		new MeshStandardMaterial({
			color: 0x767666,
			roughness: 0.48,
			metalness: 0.19,
		}),
	);
	shade.position.set(lampX, lampY + 0.08, lampZ);
	fixture.add(shade);
	const bulb = new Mesh(
		new SphereGeometry(0.104, 20, 10),
		new MeshBasicMaterial({ color: 0xffe5a2, toneMapped: false }),
	);
	bulb.scale.y = 0.68;
	bulb.position.set(lampX, lampY + 0.097, lampZ);
	fixture.add(bulb);
	box(fixture, [lampX, 4.33, lampZ], [0.026, 0.36, 0.026], 0x302e27);

	box(
		room,
		[-3.95, 1.5, -3.07],
		[1.57, 2.96, 0.83],
		0x636653,
		palette.outline,
		0.65,
	);
	for (const x of [-4.32, -3.59]) {
		box(room, [x, 1.27, -2.62], [0.638, 2.31, 0.064], 0x757966);
		box(room, [x, 1.92, -2.58], [0.53, 0.78, 0.023], 0x3b4740);
		box(room, [x + 0.19, 1.05, -2.54], [0.044, 0.25, 0.065], 0x373d34);
	}
	instrument(room, [-3.97, 3.15, -3.07], 1.24, "deck");
	const pc = new Group();
	pc.position.set(2.75, 0.71, -2.21);
	room.add(pc);
	const enamel = new MeshStandardMaterial({ color: 0x88887b, roughness: 0.81 });
	const recess = new MeshStandardMaterial({ color: 0x28312e, roughness: 0.91 });
	box(pc, [0, 0, 0], [0.68, 1.23, 1.0], enamel, palette.outline, 0.72, 0.033);
	box(pc, [0, 0.22, 0.51], [0.55, 0.54, 0.034], recess);
	for (const y of [0.36, 0.21]) {
		box(pc, [0, y, 0.532], [0.5, 0.12, 0.023], enamel);
		box(pc, [-0.025, y + 0.014, 0.547], [0.37, 0.021, 0.012], recess);
		box(pc, [0.192, y - 0.023, 0.547], [0.063, 0.029, 0.014], recess);
	}
	box(pc, [0, -0.33, 0.51], [0.54, 0.43, 0.026], recess);
	for (let vent = 0; vent < 8; vent++) {
		box(pc, [0, -0.17 - vent * 0.045, 0.534], [0.49, 0.018, 0.026], enamel);
	}
	for (const [x, color] of [
		[0.149, 0xaedcad],
		[0.197, 0xeab777],
	]) {
		const lamp = new Mesh(
			new SphereGeometry(0.014, 12, 8),
			new MeshBasicMaterial({ color, toneMapped: false }),
		);
		lamp.position.set(x, 0.017, 0.535);
		pc.add(lamp);
	}

	const wireMaterial = new MeshStandardMaterial({
		color: 0x252926,
		roughness: 0.88,
	});
	for (const off of [0, 0.22]) {
		const cable = new CatmullRomCurve3(
			[
				[1.98, 1.48, -2.26],
				[2.42 + off, 1.23, -2.62],
				[2.43 + off, 0.22, -2.72],
				[2.57 + off, 0.045, -2.96],
				[3.17, 0.036, -3.2 - off],
				[3.55, 0.036, -3.24 - off],
				[3.6, 0.24, -3.34],
			].map((point) => new Vector3(...point)),
		);
		room.add(new Mesh(new TubeGeometry(cable, 36, 0.029, 7), wireMaterial));
	}
	return { fixture, pc };
}

function disposeWorld(world: Group, screens: ReturnType<typeof roomWorkflow>) {
	const textures = new Set<Texture>();
	const geometries = new Set<BufferGeometry>();
	const materials = new Set<Material>();
	world.traverse((object) => {
		if (
			!(
				object instanceof Mesh ||
				object instanceof LineSegments ||
				object instanceof Points
			)
		)
			return;
		geometries.add(object.geometry);
		const surfaceMaterials = Array.isArray(object.material)
			? object.material
			: [object.material];
		for (const material of surfaceMaterials) materials.add(material);
	});
	for (const geometry of geometries) geometry.dispose();
	for (const material of materials) {
		for (const map of Object.values(material)) {
			if (
				map instanceof Texture &&
				map !== screens.terminal &&
				map !== screens.editor &&
				map !== screens.telemetry &&
				map !== screens.jobs &&
				map !== screens.character
			)
				textures.add(map);
		}
		material.dispose();
	}
	const bitmaps = new Set<ImageBitmap>();
	for (const texture of textures) {
		if (texture.source.data instanceof ImageBitmap)
			bitmaps.add(texture.source.data);
		texture.dispose();
	}
	for (const bitmap of bitmaps) bitmap.close();
}

export function mountRoomScene(
	root: HTMLElement,
	canvas: HTMLCanvasElement,
): RoomScene {
	const renderer = new WebGLRenderer({ canvas, alpha: true, antialias: true });
	renderer.setClearColor(new Color(palette.air), 0);
	renderer.toneMapping = ACESFilmicToneMapping;
	renderer.toneMappingExposure = 1.12;
	renderer.shadowMap.enabled = true;
	renderer.shadowMap.type = PCFShadowMap;
	renderer.shadowMap.autoUpdate = false;
	renderer.shadowMap.needsUpdate = true;
	const canWarmShaders = renderer.extensions.has("KHR_parallel_shader_compile");

	const scene = new Scene();
	scene.matrixWorldAutoUpdate = false;
	scene.fog = new Fog(0x0b131e, 7.4, 17.5);
	const room = new Group();
	const camera = new PerspectiveCamera(55, 1, 0.08, 32);
	const origin = new Vector3();
	const gaze = new Vector3();
	const lookAt = new Vector3();
	const portalScreen = new Vector3();
	const cursor = new Vector2();
	const sight = new Vector2();
	const scanCenter = new Vector2();
	const trail = new Vector4();
	const wake = new Vector4();
	const controls = root.querySelector<HTMLElement>("[data-room-controls]");
	const mediaMotion = matchMedia("(prefers-reduced-motion: reduce)");
	const events = new AbortController();
	const { signal } = events;

	const stream = godelStream();
	const workflow = roomWorkflow(renderer);
	const surfaces = roomSurfaces(root, invalidate, signal);
	floorAndWalls(room, surfaces);
	const { desk, deskFrame, panels, keyboard, mouseFrame, mug } = workstation(
		room,
		workflow,
		surfaces,
	);
	const { chair, chairFrame } = workshopChair(room);
	const shelves = bookcases(room, surfaces.walnut);
	const { fixture, pc } = workshopEquipment(room);
	const posters = wallPosters(room);
	const scan = roomWireScan(room);
	roomSurvey(room, scan);
	const keyLight = roomLighting(room);
	const portal = new Group();
	line(
		portal,
		[
			[-1.03, 0.018, 0.37],
			[-0.54, 0.018, 0.37],
			[-1.03, 0.018, 0.37],
			[-1.03, 0.018, 0.06],
			[1.03, 0.018, 0.37],
			[0.54, 0.018, 0.37],
			[1.03, 0.018, 0.37],
			[1.03, 0.018, 0.06],
			[-1.03, 0.018, -0.37],
			[-0.54, 0.018, -0.37],
			[1.03, 0.018, -0.37],
			[0.54, 0.018, -0.37],
			[0, 0.03, 0],
			[0, 0.54, 0],
		],
		palette.neon,
		0.85,
	);
	box(
		portal,
		[0, 0.035, 0],
		[0.53, 0.067, 0.34],
		palette.shadow,
		palette.neon,
		0.8,
	);
	room.add(portal, stream.points);
	scene.add(room);
	let frame = 0;
	let width = 0;
	let height = 0;
	let lastFrame = 0;
	let nextFrame = 0;
	let clock = 0;
	let scanStrength = 0;
	let pointerInside = false;
	let reduced = prefersReducedMotion();
	let onScreen = false;
	let contextReady = true;
	let active = true;
	let ready = false;
	let presented = false;
	let peripheralFrame = 0;
	let peripheralStarted = false;
	let worldDirty = false;
	let interactUntil = 0;
	let assessAfter = Number.POSITIVE_INFINITY;
	let slowTime = 0;
	let quality = 0;
	const scales = [1, 0.78, 0.56];
	let lastPointer: { x: number; at: number } | undefined;

	// Continuous rendering resumes after the comic has faded out.
	function introCoversRoom() {
		return document.documentElement.classList.contains("intro-on");
	}

	function projectRoomControls() {
		if (!controls) return;
		portalScreen
			.set(portal.position.x, 0.64, portal.position.z)
			.project(camera);
		const padding = width <= 540 ? 56 : 69;
		const x = Math.min(
			width - padding,
			Math.max(padding, (portalScreen.x + 1) * width * 0.5),
		);
		const y = Math.min(
			height - 27,
			Math.max(27, (1 - portalScreen.y) * height * 0.5),
		);
		controls.style.setProperty("--exit-x", `${Math.round(x)}px`);
		controls.style.setProperty("--exit-y", `${Math.round(y)}px`);
	}

	function render() {
		if (worldDirty) {
			scene.updateMatrixWorld(true);
			worldDirty = false;
		}
		// The lens moves a little while the gaze drifts independently past the desk.
		const drift = reduced ? 0 : Math.sin(clock * 0.28);
		const lift = reduced ? 0 : Math.sin(clock * 0.37);
		camera.position.set(
			origin.x + sight.x * 0.44 + drift * 0.11,
			origin.y + sight.y * 0.19 + lift * 0.043,
			origin.z - sight.x * 0.065,
		);
		lookAt.set(
			gaze.x + sight.x * 0.31 + drift * 0.08,
			gaze.y + sight.y * 0.26 + lift * 0.05,
			gaze.z,
		);
		camera.lookAt(lookAt);
		camera.updateMatrixWorld();
		if (controls && !controls.matches(":hover, :focus-within"))
			projectRoomControls();

		stream.uniforms.clock.value = reduced ? 0 : clock;
		stream.uniforms.wake.value.copy(wake);
		stream.uniforms.tail.value.copy(trail);
		workflow.render(clock, reduced, quality > 0);
		scan.updateVisibility(camera);
		renderer.render(scene, camera);
	}

	function animate(now: number) {
		frame = 0;
		if (
			!width ||
			!height ||
			!ready ||
			!active ||
			!contextReady ||
			!onScreen ||
			document.hidden ||
			(presented && introCoversRoom())
		)
			return;
		const interacting = now < interactUntil;
		const fps = quality ? (interacting ? 30 : 18) : interacting ? 60 : 24;
		const period = 1000 / fps;
		if (!reduced && now + 2 < nextFrame) {
			invalidate();
			return;
		}
		nextFrame =
			nextFrame && Math.abs(now - nextFrame) < period
				? nextFrame + period
				: now + period;
		const elapsed = lastFrame ? (now - lastFrame) / 1000 : 1 / 60;
		const dt = Math.min(0.12, elapsed);
		lastFrame = now;
		if (!reduced) {
			clock += Math.min(1, elapsed);
			sight.lerp(cursor, 1 - Math.exp(-4.65 * dt));
			trail.lerp(wake, 1 - Math.exp(-6.8 * dt));
			wake.z *= Math.exp(-3.1 * dt);
			if (now > assessAfter && quality < scales.length - 1) {
				const gap = elapsed * 1000;
				slowTime =
					gap > period + 22
						? slowTime + Math.min(gap, 250)
						: Math.max(0, slowTime - gap);
				if (slowTime >= 950) {
					quality++;
					slowTime = 0;
					assessAfter = now + 650;
					root.dataset.quality = quality === 1 ? "balanced" : "low";
					setResolution();
					stream.setDensity(quality === 1 ? 0.7 : 0.49);
				}
			}
		}
		const target = pointerInside ? 1 : 0;
		scanStrength = reduced
			? target
			: scanStrength + (target - scanStrength) * (1 - Math.exp(-16 * dt));
		scan.probe.value.set(
			scanCenter.x,
			scanCenter.y,
			scanStrength,
			scan.probe.value.w,
		);
		render();
		presented = true;
		if (root.dataset.render === "loading") {
			root.dataset.render = "ready";
		}
		if (!peripheralStarted && !peripheralFrame) {
			peripheralFrame = requestAnimationFrame(() => {
				peripheralFrame = 0;
				if (!active || signal.aborted) return;
				peripheralStarted = true;
				void loadDetails();
			});
		}
		if (!reduced) invalidate();
	}

	function invalidate() {
		// Paint the first frame behind the room's own intro, then pause until the curtain lifts.
		if (
			!frame &&
			ready &&
			active &&
			contextReady &&
			onScreen &&
			!document.hidden &&
			(!presented || !introCoversRoom())
		) {
			frame = requestAnimationFrame(animate);
		}
	}

	function wakeInteraction() {
		const now = performance.now();
		if (now >= interactUntil) nextFrame = 0;
		interactUntil = now + 520;
		invalidate();
	}

	function clearPointer() {
		lastPointer = undefined;
		pointerInside = false;
		cursor.set(0, 0);
		wakeInteraction();
	}

	function setResolution() {
		const ratio =
			Math.min(devicePixelRatio, 1.5, Math.sqrt(1500000 / (width * height))) *
			scales[quality];
		renderer.setDrawingBufferSize(width, height, ratio);
		renderer.getDrawingBufferSize(scan.viewport.value);
		scan.probe.value.w =
			Math.min(212, Math.max(94, Math.min(width, height) * 0.235)) * ratio;
		stream.uniforms.viewportHeight.value = height * ratio;
		stream.uniforms.pixelRatio.value = ratio;
	}

	function resize() {
		const bounds = canvas.getBoundingClientRect();
		width = Math.round(bounds.width);
		height = Math.round(bounds.height);
		if (!width || !height) return;
		camera.aspect = width / height;
		const portrait = camera.aspect <= 0.8;
		origin.set(portrait ? -0.04 : 1.16, 2.61, portrait ? 6.65 : 5.34);
		gaze.set(portrait ? -0.23 : -1.04, 2.09, -2.18);
		portal.position.set(portrait ? 1.13 : 2.3, 0, portrait ? 2.31 : -0.15);
		camera.fov = portrait ? 67 : 53;
		camera.updateProjectionMatrix();
		if (contextReady) {
			camera.position.copy(origin);
			camera.lookAt(gaze);
			camera.updateMatrixWorld();
			projectRoomControls();
		}
		setResolution();
		stream.uniforms.frameAspect.value = camera.aspect;
		stream.uniforms.portrait.value = portrait ? 1 : 0;
		scene.updateMatrixWorld(true);
		invalidate();
	}

	function configureMotion() {
		reduced = prefersReducedMotion();
		canvas.tabIndex = reduced || !contextReady || !active ? -1 : 0;
		if (reduced) {
			clearPointer();
			sight.set(0, 0);
			wake.set(0, 0, 0, 0);
			trail.set(0, 0, 0, 0);
			scanStrength = scan.probe.value.z = 0;
		}
		lastFrame = nextFrame = 0;
		wakeInteraction();
	}

	function point(event: PointerEvent) {
		if (!event.isPrimary || !active) return;
		const bounds = canvas.getBoundingClientRect();
		const x = Math.max(
			-1,
			Math.min(1, ((event.clientX - bounds.left) / bounds.width) * 2 - 1),
		);
		const y = Math.max(
			-1,
			Math.min(1, 1 - ((event.clientY - bounds.top) / bounds.height) * 2),
		);
		cursor.set(x, y);
		scanCenter.set((x + 1) / 2, (y + 1) / 2);
		pointerInside = true;
		wakeInteraction();
		if (reduced) return;
		const elapsed = lastPointer
			? Math.max(0.014, (event.timeStamp - lastPointer.at) / 1000)
			: 0.03;
		const dx = lastPointer ? x - lastPointer.x : 0;
		const speed = Math.hypot(x - wake.x, y - wake.y) / elapsed;
		wake.set(
			x,
			y,
			Math.min(1, Math.max(wake.z, 0.32 + speed * 0.051)),
			Math.sign(dx),
		);
		lastPointer = { x, at: event.timeStamp };
	}

	root.addEventListener("pointerenter", point, { signal, passive: true });
	root.addEventListener("pointermove", point, { signal, passive: true });
	root.addEventListener("pointerdown", point, { signal, passive: true });
	root.addEventListener("pointerleave", clearPointer, { signal });
	root.addEventListener(
		"pointerup",
		(event) => {
			if (event.pointerType !== "mouse") clearPointer();
		},
		{ signal },
	);
	root.addEventListener("pointercancel", clearPointer, { signal });
	canvas.addEventListener(
		"keydown",
		(event) => {
			if (reduced) return;
			const arrows: Record<string, [number, number]> = {
				ArrowLeft: [-0.27, 0],
				ArrowRight: [0.27, 0],
				ArrowUp: [0, 0.27],
				ArrowDown: [0, -0.27],
			};
			const shift = arrows[event.key];
			if (shift) cursor.add(new Vector2(...shift)).clampScalar(-1, 1);
			else if (event.key === "Home") clearPointer();
			else return;
			wakeInteraction();
			event.preventDefault();
		},
		{ signal },
	);

	mediaMotion.addEventListener("change", configureMotion, { signal });
	const motionObserver = new MutationObserver(configureMotion);
	motionObserver.observe(document.documentElement, {
		attributeFilter: ["class"],
	});
	const resizeObserver = new ResizeObserver(resize);
	resizeObserver.observe(canvas);
	const visibility = new IntersectionObserver(([entry]) => {
		onScreen = entry.isIntersecting;
		lastFrame = nextFrame = 0;
		invalidate();
	});
	visibility.observe(root);
	document.addEventListener(
		"visibilitychange",
		() => {
			lastFrame = nextFrame = 0;
			invalidate();
		},
		{ signal },
	);

	canvas.addEventListener(
		"webglcontextlost",
		(event) => {
			event.preventDefault();
			contextReady = false;
			if (active) root.dataset.render = "fallback";
			canvas.tabIndex = -1;
			controls?.style.removeProperty("--exit-x");
			controls?.style.removeProperty("--exit-y");
		},
		{ signal },
	);
	canvas.addEventListener(
		"webglcontextrestored",
		() => {
			contextReady = true;
			renderer.shadowMap.needsUpdate = true;
			workflow.refresh();
			if (active) root.dataset.render = "loading";
			resize();
			configureMotion();
		},
		{ signal },
	);

	configureMotion();
	resize();
	root.dataset.render = "loading";
	root.dataset.quality = "full";
	root.dataset.character = "loading";
	const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
	root.dataset.props = "loading";
	function refreshDetails() {
		worldDirty = true;
		renderer.shadowMap.needsUpdate = true;
		invalidate();
	}

	const load = async (
		url: string | undefined,
		place: (model: Group) => void,
		priority: RequestPriority = "low",
	) => {
		if (!url) return false;
		try {
			const response = await fetch(url, { signal, priority });
			if (!response.ok) return false;
			const { scene: model } = await loader.parseAsync(
				await response.arrayBuffer(),
				"",
			);
			if (signal.aborted) {
				disposeWorld(model, workflow);
				return false;
			}
			model.traverse((object) => {
				if (object instanceof Mesh)
					object.castShadow = object.receiveShadow = true;
			});
			try {
				place(model);
				refreshDetails();
				return true;
			} catch {
				if (!model.parent) disposeWorld(model, workflow);
				return false;
			}
		} catch {
			return false;
		}
	};

	async function loadPrimary() {
		const props = await Promise.all([
			load(root.dataset.desk, (model) => {
				model.scale.set(2.6, 1.886, 1.86);
				model.position.y = -0.015;
				const deskMaterials = new Set<MeshStandardMaterial>();
				model.traverse((part) => {
					if (
						part instanceof Mesh &&
						part.material instanceof MeshStandardMaterial
					)
						deskMaterials.add(part.material);
				});
				for (const material of deskMaterials) {
					material.color.multiplyScalar(0.32);
					material.metalness = 0.22;
					material.roughness = 0.96;
				}
				desk.add(model);
				scan.outline(model);
				deskFrame.visible = false;
				batchRoomProp(model);
			}),
			load(root.dataset.chair, (model) => {
				const casterBase = new Group();
				casterBase.position.x = -0.92;
				casterBase.rotation.y = Math.PI / 5;
				for (const part of [...model.children]) {
					if (/^HB_(?:Caster|Star|Wheel)/.test(part.name)) {
						part.position.x += 0.92;
						casterBase.add(part);
					}
					if (part.name.startsWith("HB_Arm")) {
						const right = part.name.endsWith("-1");
						part.position.z += right ? 0.069 : -0.04;
						if (right) part.position.y += 0.005;
						else {
							part.position.x += 0.064;
							part.position.y -= 0.033;
						}
					}
					if (
						/^HB_(?:Back|Head|LowerRim|Lumbar|MeshBack|RearYoke)/.test(
							part.name,
						)
					)
						part.position.z -= 0.081;
				}
				model.add(casterBase);
				model.position.set(-1.656, -0.015, 0.055);
				model.rotation.y = Math.PI;
				model.scale.set(1.8, 1.625, 1.7);
				chair.add(model);
				chairFrame.visible = false;
				batchRoomProp(model);
			}),
			load(
				root.dataset.monitors,
				(model) => {
					finishWorkstationPanels(model, panels);
					for (const { panel } of panels) scan.outline(panel);
				},
				"auto",
			),
			load(root.dataset.lamp, (model) => {
				model.position.set(1.69 - 0.6 * 2.38, 2.47 - 0.7 * 1.028, -1.18);
				model.scale.set(2.38, 1.028, 2.38);
				model.traverse((part) => {
					if (
						!(part instanceof Mesh) ||
						!(part.material instanceof MeshStandardMaterial)
					)
						return;
					if (part.name.endsWith("_Bulb")) {
						part.material.emissive.set(0xffb876);
						part.material.emissiveIntensity = 1.15;
					} else if (part.name.endsWith("_Shade")) {
						part.material.color.multiplyScalar(0.61);
					}
				});
				room.add(model);
				fixture.visible = false;
				batchRoomProp(model);
			}),
		]);
		return props.every(Boolean);
	}

	async function loadPeripherals() {
		const props = await Promise.all([
			load(root.dataset.peripherals, (model) => {
				model.position.set(-0.66, 1.472, 0.459);
				model.scale.setScalar(1.74);
				desk.add(model);
				keyboard.visible = mouseFrame.visible = false;
			}),
			load(root.dataset.shelf, (model) => {
				model.scale.set(1.34, 1.74, 1.27);
				const twins = [model, model.clone()];
				for (const [index, { shelf, frame }] of shelves.entries()) {
					shelf.add(twins[index]);
					scan.outline(twins[index]);
					frame.visible = false;
				}
			}),
			load(root.dataset.books, (model) => {
				model.position.set(1.86, 1.471, -1.125);
				model.rotation.y = 1.35;
				model.scale.setScalar(1.5);
				room.add(model);
				batchRoomProp(model);
			}),
			load(
				root.dataset.bookKit,
				(model) => {
					shelvedBooks(
						model,
						shelves.map(({ shelf }) => shelf),
					);
				},
				"auto",
			),
			load(root.dataset.tower, (model) => {
				model.position.set(2.77, -0.015, -1.43);
				model.rotation.y = -0.09;
				model.scale.setScalar(2.1);
				fitCaseLight(model);
				room.add(model);
				scan.outline(model);
				pc.visible = false;
				batchRoomProp(model);
			}),
			load(root.dataset.server, (model) => {
				fitServerCabinet(model);
				room.add(model);
				scan.outline(model);
			}),
			...posters.map(({ frame, paper }, i) =>
				loadRoomPrint(
					[
						root.dataset.posterOne,
						root.dataset.posterTwo,
						root.dataset.posterThree,
					][i],
					signal,
					(image) => {
						paper.map = paper.emissiveMap = image;
						paper.needsUpdate = true;
						frame.visible = true;
						refreshDetails();
					},
				),
			),
			loadRoomPrint(root.dataset.mug, signal, (image) => {
				mug.applyArt(image);
				refreshDetails();
			}),
		]);
		return props.every(Boolean);
	}

	let character: Group | undefined;
	async function loadCharacter(
		modelUrl: string | undefined,
		detail: "preview" | "ready",
	) {
		if (!modelUrl) throw new Error("Missing room character URL");
		const response = await fetch(modelUrl, { signal });
		if (!response.ok) throw new Error("Room character request failed");
		const data = await response.arrayBuffer();
		const { scene: model } = await loader.parseAsync(data, "");
		if (signal.aborted) {
			disposeWorld(model, workflow);
			return;
		}
		// The export is seat-aligned. Its +Z front points toward the desk here.
		workflow.setCharacter(model);
		if (character) {
			character.removeFromParent();
			disposeWorld(character, workflow);
		}
		character = model;
		model.position.y = -0.014;
		model.rotation.y = Math.PI;
		model.traverse((object) => {
			if (object instanceof Mesh)
				object.castShadow = object.receiveShadow = true;
		});
		chair.add(model);
		scene.updateMatrixWorld(true);
		renderer.shadowMap.needsUpdate = true;
		root.dataset.character = detail;
		if (detail === "preview" && canWarmShaders)
			await renderer.compileAsync(model, camera, scene);
		invalidate();
	}
	async function loadDetails() {
		const detailedCharacter = loadCharacter(root.dataset.model, "ready").catch(
			() => {
				if (signal.aborted || character) return;
				root.dataset.character = "unavailable";
				workflow.modelFailed();
				invalidate();
			},
		);
		const loaded = await Promise.all([loadPrimary(), loadPeripherals()]);
		if (signal.aborted) return;
		root.dataset.props = loaded.every(Boolean) ? "ready" : "fallback";
		assessAfter = performance.now() + 600;
		refreshDetails();

		// Prepare the detailed materials while the comic is opaque. Otherwise the
		// first visible frame has to compile every variant and upload every map.
		await detailedCharacter;
		if (signal.aborted || !contextReady || !introCoversRoom()) return;
		await renderer.compileAsync(scene, camera).catch(() => {});
		if (signal.aborted || !contextReady || !introCoversRoom()) return;
		const maps = new Set<Texture>();
		scene.traverseVisible((object) => {
			if (!(object instanceof Mesh)) return;
			const materials = Array.isArray(object.material)
				? object.material
				: [object.material];
			for (const material of materials) {
				for (const value of Object.values(material)) {
					if (value instanceof Texture && !value.isRenderTargetTexture)
						maps.add(value);
				}
			}
		});
		for (const map of maps) {
			await new Promise<void>((resolve) =>
				requestAnimationFrame(() => resolve()),
			);
			if (!active || !contextReady || signal.aborted || !introCoversRoom())
				break;
			try {
				renderer.initTexture(map);
			} catch {
				// Optional warm-up. The normal draw path still owns texture upload.
				break;
			}
		}
		// A full first draw can still compile shadow variants. Use the start of
		// the comic only if everything is ready. Never wait for it on release.
		if (signal.aborted || !introCoversRoom()) return;
		document.addEventListener(
			"intro:manga",
			() => {
				peripheralFrame = requestAnimationFrame(() => {
					peripheralFrame = 0;
					if (
						active &&
						contextReady &&
						onScreen &&
						width &&
						height &&
						!document.hidden &&
						introCoversRoom() &&
						!document.documentElement.classList.contains("intro-releasing")
					)
						render();
				});
			},
			{ once: true, signal },
		);
	}
	// Compile alongside the preview download. Without parallel shaders, leave
	// the first terminal beat (165 ms) free for an immediate tap on Start Reading.
	function preparePreview() {
		if (canWarmShaders) return renderer.compileAsync(scene, camera);
		if (introCoversRoom())
			return new Promise<void>((resolve) => setTimeout(resolve, 165));
	}
	void Promise.allSettled([
		loadCharacter(root.dataset.startModel, "preview"),
		preparePreview(),
	]).then(() => {
		if (signal.aborted) return;
		ready = true;
		scene.updateMatrixWorld(true);
		invalidate();
	});

	return {
		setActive(value) {
			active = value;
			cancelAnimationFrame(frame);
			frame = 0;
			lastFrame = nextFrame = 0;
			canvas.tabIndex = value && !reduced && contextReady ? 0 : -1;
			if (value && !contextReady) root.dataset.render = "fallback";
			invalidate();
		},
		dispose() {
			cancelAnimationFrame(frame);
			cancelAnimationFrame(peripheralFrame);
			events.abort();
			canvas.tabIndex = -1;
			controls?.style.removeProperty("--exit-x");
			controls?.style.removeProperty("--exit-y");
			resizeObserver.disconnect();
			visibility.disconnect();
			motionObserver.disconnect();
			stream.dispose();
			workflow.dispose();
			keyLight.shadow.dispose();
			disposeWorld(room, workflow);
			renderer.dispose();
		},
	};
}
