import {
	Box3,
	BoxGeometry,
	CanvasTexture,
	CylinderGeometry,
	Group,
	InstancedMesh,
	Matrix4,
	Mesh,
	MeshBasicMaterial,
	MeshStandardMaterial,
	Object3D,
	PlaneGeometry,
	SRGBColorSpace,
	TorusGeometry,
	Vector3,
} from "three";
import { box, type Position, palette } from "./room-geometry";

type InstrumentKind = "scope" | "receiver" | "deck";

function instrumentFace(kind: InstrumentKind) {
	const canvas = document.createElement("canvas");
	canvas.width = 768;
	canvas.height = 192;
	const ctx = canvas.getContext("2d");
	if (!ctx) return undefined;
	const base = ctx.createLinearGradient(0, 0, 0, 192);
	base.addColorStop(0, kind === "deck" ? "#383e44" : "#354048");
	base.addColorStop(1, "#212b33");
	ctx.fillStyle = base;
	ctx.fillRect(0, 0, 768, 192);
	ctx.strokeStyle = "#9ba79d";
	ctx.globalAlpha = 0.47;
	ctx.lineWidth = 1.5;
	ctx.strokeRect(11, 11, 746, 170);
	ctx.globalAlpha = 1;

	for (const x of [19, 749]) {
		for (const y of [20, 171]) {
			ctx.fillStyle = "#81908f";
			ctx.beginPath();
			ctx.arc(x, y, 5.5, 0, Math.PI * 2);
			ctx.fill();
			ctx.strokeStyle = "#222d33";
			ctx.beginPath();
			ctx.moveTo(x - 3, y + 2);
			ctx.lineTo(x + 3, y - 2);
			ctx.stroke();
		}
	}
	ctx.font = "600 16px monospace";
	ctx.fillStyle = "#b2b8a8";
	ctx.fillText(
		kind === "scope"
			? "XY STORAGE SCOPE"
			: kind === "receiver"
				? "HF TRANSCEIVER"
				: "REEL RECORDER",
		34,
		36,
	);

	if (kind === "scope") {
		const screen = ctx.createLinearGradient(0, 45, 0, 156);
		screen.addColorStop(0, "#0e272e");
		screen.addColorStop(1, "#153f46");
		ctx.fillStyle = "#111c22";
		ctx.fillRect(28, 44, 458, 127);
		ctx.fillStyle = screen;
		ctx.fillRect(35, 51, 444, 113);
		ctx.strokeStyle = "#3b6667";
		ctx.lineWidth = 1;
		ctx.beginPath();
		for (let i = 0; i <= 12; i++) {
			ctx.moveTo(40 + i * 36, 55);
			ctx.lineTo(40 + i * 36, 160);
		}
		for (let i = 0; i <= 6; i++) {
			ctx.moveTo(42, 56 + i * 17);
			ctx.lineTo(474, 56 + i * 17);
		}
		ctx.stroke();
		ctx.strokeStyle = "#9fe9d4";
		ctx.lineWidth = 2.8;
		ctx.beginPath();
		for (let x = 43; x < 471; x++) {
			const d = x - 43;
			const y =
				105 +
				Math.sin(d * 0.047) * 30 * Math.exp(-d * 0.0024) +
				Math.sin(d * 0.134) * 2;
			x === 43 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
		}
		ctx.stroke();
	} else if (kind === "receiver") {
		ctx.fillStyle = "#151e23";
		ctx.fillRect(31, 49, 350, 77);
		ctx.strokeStyle = "#6d777b";
		ctx.strokeRect(35, 53, 342, 68);
		ctx.strokeStyle = "#b3c7bb";
		ctx.beginPath();
		for (let i = 0; i <= 32; i++) {
			const x = 46 + i * 9.8;
			ctx.moveTo(x, 112);
			ctx.lineTo(x, i % 5 === 0 ? 89 : 103);
		}
		ctx.stroke();
		ctx.fillStyle = "#b9d5bd";
		ctx.font = "600 19px monospace";
		ctx.fillText("  7.142  MHz", 62, 81);
		ctx.fillStyle = "#e0af83";
		ctx.fillRect(198, 91, 3, 23);
	} else {
		ctx.fillStyle = "#161f24";
		ctx.fillRect(35, 43, 360, 122);
		ctx.fillStyle = "#4e5659";
		ctx.fillRect(48, 150, 334, 2);
	}
	ctx.fillStyle = "#b7baab";
	ctx.font = "500 13px monospace";
	ctx.fillText(
		kind === "scope"
			? "GAIN    LEVEL   TIME"
			: kind === "receiver"
				? "BAND    TUNE    VOL"
				: "LEVEL   IN      OUT",
		520,
		56,
	);
	for (let i = 0; i < 18; i++) {
		const x = 511 + i * 12;
		ctx.fillStyle = i % 3 === 0 ? "#55616a" : "#202a2e";
		ctx.fillRect(x, 130, 5, 23);
	}
	ctx.fillStyle = "#9ca79b";
	ctx.fillText("POWER", 526, 173);
	const texture = new CanvasTexture(canvas);
	texture.colorSpace = SRGBColorSpace;
	texture.anisotropy = 4;
	return texture;
}

const equipmentTextures = new WeakMap<
	Group,
	Map<InstrumentKind, ReturnType<typeof instrumentFace>>
>();

export function instrument(
	room: Group,
	at: Position,
	width: number,
	kind: InstrumentKind,
): Group {
	const holder = new Group();
	holder.position.set(...at);
	room.add(holder);
	const height = kind === "scope" ? 0.39 : kind === "deck" ? 0.335 : 0.31;
	const cover = new MeshStandardMaterial({
		color: kind === "scope" ? 0x626f75 : kind === "deck" ? 0x575b62 : 0x686b66,
		roughness: 0.73,
		metalness: 0.28,
	});
	const metal = new MeshStandardMaterial({
		color: 0x8f9290,
		metalness: 0.44,
		roughness: 0.49,
	});
	const dark = new MeshStandardMaterial({ color: 0x222a31, roughness: 0.88 });
	box(
		holder,
		[0, 0, 0],
		[width, height, 0.48],
		cover,
		palette.outline,
		0.56,
		0.037,
	);
	box(
		holder,
		[0, -0.02, 0.24],
		[width * 0.975, height * 0.84, 0.034],
		dark,
		palette.structure,
		0.37,
		0.019,
	);

	let textures = equipmentTextures.get(room);
	if (!textures) {
		textures = new Map();
		equipmentTextures.set(room, textures);
	}
	if (!textures.has(kind)) textures.set(kind, instrumentFace(kind));
	const print = textures.get(kind);
	const plate = new Mesh(
		new PlaneGeometry(width * 0.943, height * 0.79),
		new MeshStandardMaterial({
			map: print,
			color: 0xc4c8be,
			roughness: 0.82,
			emissiveMap: kind === "scope" ? print : null,
			emissive: 0xc3f0d8,
			emissiveIntensity: kind === "scope" ? 0.29 : 0,
		}),
	);
	plate.position.set(0, -0.02, 0.259);
	plate.receiveShadow = true;
	holder.add(plate);

	const glow = new Mesh(
		new CylinderGeometry(0.012, 0.012, 0.012, 10),
		new MeshBasicMaterial({
			color: kind === "deck" ? 0xe6af75 : 0x99dfc5,
			toneMapped: false,
		}),
	);
	glow.rotation.x = Math.PI / 2;
	glow.position.set(width * 0.445, -height * 0.32, 0.272);
	holder.add(glow);
	const knobs = new InstancedMesh(
		new CylinderGeometry(1, 0.89, 1, 19),
		metal,
		3,
	);
	const pose = new Object3D();
	for (let k = 0; k < 3; k++) {
		const radius = (k === 1 ? 0.124 : 0.083) * height;
		pose.position.set(width * (0.188 + k * 0.101), 0.002, 0.279);
		pose.rotation.x = Math.PI / 2;
		pose.scale.set(radius, 0.038, radius);
		pose.updateMatrix();
		knobs.setMatrixAt(k, pose.matrix);
	}
	knobs.castShadow = knobs.receiveShadow = true;
	holder.add(knobs);
	for (const x of [-width * 0.37, width * 0.37]) {
		const foot = new Mesh(new BoxGeometry(0.097, 0.033, 0.26), dark);
		foot.position.set(x, -height * 0.51, 0.014);
		holder.add(foot);
	}
	if (kind === "deck") {
		const spoolMaterial = new MeshStandardMaterial({
			color: 0x9aa7a5,
			metalness: 0.58,
			roughness: 0.46,
		});
		const spoolGeo = new TorusGeometry(height * 0.195, height * 0.024, 6, 24);
		const hubGeo = new CylinderGeometry(
			height * 0.054,
			height * 0.054,
			0.022,
			12,
		);
		for (const x of [-width * 0.326, -width * 0.12]) {
			const ring = new Mesh(spoolGeo, spoolMaterial);
			ring.position.set(x, -height * 0.013, 0.271);
			const hub = new Mesh(hubGeo, spoolMaterial);
			hub.rotation.x = Math.PI / 2;
			hub.position.copy(ring.position);
			holder.add(ring, hub);
		}
	}
	return holder;
}

// Board heights measured from the source bookcase at its installed scale.
// Upper and lower faces measured from the six bays in Wooden Bookshelf Worn.
const boardFaces = [
	[0.1076, 0.3479],
	[0.3919, 0.6275],
	[0.6715, 0.9165],
	[0.9605, 1.2325],
	[1.2765, 1.6194],
	[1.6634, 2.0192],
].map(([floor, ceiling]) => ({ floor: floor * 1.74, ceiling: ceiling * 1.74 }));

export function bookcases(
	room: Group,
	walnut: MeshStandardMaterial,
): { shelf: Group; frame: Group }[] {
	const cases: { shelf: Group; frame: Group }[] = [];
	const ebony = new MeshStandardMaterial({ color: 0x343238, roughness: 0.83 });
	const hardware = new MeshStandardMaterial({
		color: 0x7e7461,
		metalness: 0.36,
		roughness: 0.51,
	});
	for (const depth of [-1.5, 0.46]) {
		const shelf = new Group();
		shelf.position.set(-4.49, 0, depth);
		shelf.rotation.y = Math.PI / 2;
		room.add(shelf);
		const frame = new Group();
		shelf.add(frame);
		cases.push({ shelf, frame });
		box(
			frame,
			[0, 1.78, -0.293],
			[1.7, 3.39, 0.063],
			ebony,
			palette.outline,
			0.4,
		);
		box(frame, [0, 0.092, 0.012], [1.82, 0.183, 0.76], walnut, palette.outline);
		box(
			frame,
			[0, 3.52, 0.003],
			[1.94, 0.16, 0.79],
			walnut,
			palette.outline,
			0.75,
			0.036,
		);
		box(frame, [0, 3.416, 0.023], [1.85, 0.056, 0.75], ebony, palette.outline);
		for (const x of [-0.87, 0.87]) {
			box(
				frame,
				[x, 1.8, 0],
				[0.125, 3.3, 0.69],
				walnut,
				palette.outline,
				0.58,
			);
			box(
				frame,
				[x, 1.8, 0.359],
				[0.045, 3.26, 0.022],
				ebony,
				palette.structure,
				0.38,
			);
		}

		for (const { floor: y } of boardFaces) {
			box(
				frame,
				[0, y - 0.042, 0.008],
				[1.63, 0.083, 0.68],
				walnut,
				palette.outline,
				0.54,
				0.013,
			);
			const edging = new Mesh(new BoxGeometry(1.59, 0.013, 0.018), hardware);
			edging.position.set(0, y - 0.036, 0.353);
			frame.add(edging);
		}
	}
	return cases;
}

export function shelvedBooks(model: Group, shelves: Group[]): void {
	const groups = Array.from({ length: 7 }, () => new Group());
	for (const part of [...model.children]) {
		const volume = /^BKE_([0-3])(?:Cover|Pages)$/.exec(part.name);
		if (volume) groups[Number(volume[1])].add(part);
		else if (part.name.startsWith("BKD_")) groups[4].add(part);
		else if (part.name.startsWith("BKH_")) groups[5].add(part);
		else if (part.name.startsWith("BKS_")) groups[6].add(part);
	}
	if (groups.some((group) => group.children.length === 0))
		throw new Error("Incomplete room book kit");

	const turnUpright = new Matrix4()
		.makeRotationY(Math.PI / 2)
		.multiply(new Matrix4().makeRotationX(-Math.PI / 2));
	const volumes = groups.map((group, index) => {
		const orientation =
			index === 4 || index === 5 ? turnUpright : new Matrix4();
		const bounds = new Box3().setFromObject(group).applyMatrix4(orientation);
		const center = bounds.getCenter(new Vector3());
		const origin = new Matrix4()
			.makeTranslation(-center.x, -bounds.min.y, -center.z)
			.multiply(orientation);
		return { group, origin, size: bounds.getSize(new Vector3()) };
	});
	for (const [cabinet, shelf] of shelves.entries()) {
		const placements = volumes.map(() => [] as Matrix4[]);
		for (const [tier, bay] of boardFaces.entries()) {
			const height = bay.ceiling - bay.floor;
			// The inset leaves clearance at each stile and keeps the spines behind the front edge.
			const front = 0.243;
			const stackWidth = 0.39;
			const stackLeft = 0.305;
			const count = 9 + ((cabinet + tier) % 2);
			let edge = -0.72;
			for (let i = 0; i < count; i++) {
				const kind =
					i === 2 || i === 6
						? 4 + ((tier + cabinet + i) % 2)
						: (tier + cabinet + i) % 4;
				const { size } = volumes[kind];
				const width =
					kind === 4 ? 0.103 : kind === 5 ? 0.082 : 0.068 + (i % 3) * 0.006;
				if (edge + width > stackLeft - 0.045) break;
				const physicalHeight = Math.min(
					0.49,
					height * (0.79 + (i % 4) * 0.025),
				);
				const depth = Math.min(0.322, size.z * 1.7);
				const book = new Matrix4().makeScale(
					width / size.x,
					physicalHeight / size.y,
					depth / size.z,
				);
				book.setPosition(
					edge + width / 2,
					bay.floor + 0.006,
					front - depth / 2 - (i % 3) * 0.012,
				);
				placements[kind].push(book);
				edge += width + 0.017;
			}
			const { size } = volumes[6];
			const stack = new Matrix4().makeScale(
				stackWidth / size.x,
				0.175 / size.y,
				0.316 / size.z,
			);
			stack.setPosition(
				stackLeft + stackWidth / 2,
				bay.floor + 0.006,
				front - 0.158,
			);
			placements[6].push(stack);
		}
		for (const [kind, { group, origin }] of volumes.entries()) {
			const poses = placements[kind];
			if (!poses.length) continue;
			for (const part of group.children) {
				if (!(part instanceof Mesh)) continue;
				part.updateMatrix();
				const local = origin.clone().multiply(part.matrix);
				const copies = new InstancedMesh(
					part.geometry,
					part.material,
					poses.length,
				);
				copies.name = part.name;
				for (const [index, pose] of poses.entries()) {
					copies.setMatrixAt(
						index,
						new Matrix4().multiplyMatrices(pose, local),
					);
				}
				copies.castShadow = copies.receiveShadow = true;
				shelf.add(copies);
			}
		}
	}
}
