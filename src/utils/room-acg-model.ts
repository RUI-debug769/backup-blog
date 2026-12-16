import {
	AmbientLight,
	Box3,
	BufferAttribute,
	BufferGeometry,
	Color,
	DirectionalLight,
	GridHelper,
	Group,
	type Material,
	Mesh,
	MeshBasicMaterial,
	MeshStandardMaterial,
	OrthographicCamera,
	Scene,
	type Texture,
	Vector3,
	type WebGLRenderer,
	WebGLRenderTarget,
} from "three";

export type CharacterView = "clay" | "topology" | "material";

export function roomCharacterPreview(
	width: number,
	height: number,
): {
	texture: Texture;
	readonly triangles: number;
	setModel(model: Group): void;
	render(
		renderer: WebGLRenderer,
		time: number,
		view: CharacterView,
		economical: boolean,
	): void;
	dispose(): void;
} {
	const target = new WebGLRenderTarget(width, height);
	const scene = new Scene();
	scene.background = new Color(0x252d30);
	const camera = new OrthographicCamera();
	camera.near = 0.05;
	camera.far = 24;
	camera.position.set(0.55, 1.35, 5);

	const key = new DirectionalLight(0xffead3, 2.55);
	key.position.set(-2, 3, 3);
	const rim = new DirectionalLight(0xc0e9e1, 1.5);
	rim.position.set(2, 1.9, -2);
	const grid = new GridHelper(4, 19, 0x657976, 0x404d4c);
	grid.position.y = -0.04;
	const actor = new Group();
	scene.add(actor, new AmbientLight(0xe0e6ef, 0.92), key, rim, grid);

	const clay = new MeshStandardMaterial({ color: 0xb1ada3, roughness: 0.78 });
	const wire = new MeshBasicMaterial({ color: 0x83c9b9, wireframe: true });
	const parts: { mesh: Mesh; original: Material | Material[] }[] = [];
	let preview:
		| { mesh: Mesh; full: BufferGeometry; light: BufferGeometry }
		| undefined;
	let worker: Worker | undefined;
	let compact = false;
	let triangles = 0;
	let previousView: CharacterView | undefined;
	let previewRequested = false;

	function setModel(model: Group) {
		worker?.terminate();
		worker = undefined;
		preview?.light.dispose();
		preview = undefined;
		previewRequested = false;
		actor.clear();
		parts.length = 0;
		triangles = 0;
		const copy = model.clone();
		const bounds = new Box3().setFromObject(copy);
		const center = bounds.getCenter(new Vector3());
		const size = bounds.getSize(new Vector3());
		copy.position.x -= center.x;
		copy.position.z -= center.z;
		copy.traverse((object) => {
			if (!(object instanceof Mesh)) return;
			parts.push({ mesh: object, original: object.material });
			const geometry = object.geometry;
			triangles +=
				(geometry.index?.count ?? geometry.getAttribute("position").count) / 3;
		});
		actor.add(copy);

		const halfHeight = size.y * 0.64;
		const halfWidth = Math.max(
			halfHeight * (width / height),
			Math.hypot(size.x, size.z) * 0.58,
		);
		camera.top = halfHeight;
		camera.bottom = -halfHeight;
		camera.left = -halfWidth;
		camera.right = halfWidth;
		camera.position.y = center.y + size.y * 0.13;
		camera.lookAt(0, center.y, 0);
		camera.updateProjectionMatrix();
		previousView = undefined;
	}

	function preparePreview() {
		// The seated export uses a single textured mesh. Share its vertices and
		// material with the in-screen copy, and simplify only the triangle index.
		const mesh = parts.length === 1 ? parts[0].mesh : undefined;
		const full = mesh?.geometry;
		const index = full?.index;
		const position = full?.getAttribute("position");
		if (
			!mesh ||
			!full ||
			!index ||
			!(position instanceof BufferAttribute) ||
			!(position.array instanceof Float32Array) ||
			index.count < 90_000
		)
			return;

		try {
			const job = new Worker(
				new URL("./room-preview-worker.ts", import.meta.url),
				{ type: "module" },
			);
			worker = job;
			const finish = () => {
				job.terminate();
				worker = undefined;
			};
			job.onerror = finish;
			job.onmessage = (event: MessageEvent<Uint32Array | null>) => {
				finish();
				if (!event.data) return;
				const light = new BufferGeometry();
				for (const [name, attribute] of Object.entries(full.attributes))
					light.setAttribute(name, attribute);
				light.setIndex(new BufferAttribute(event.data, 1));
				preview = { mesh, full, light };
			};
			const indices = new Uint32Array(index.array);
			const positions = new Float32Array(position.array);
			job.postMessage({ indices, positions }, [
				indices.buffer,
				positions.buffer,
			]);
		} catch {
			worker?.terminate();
			worker = undefined;
		}
	}

	function render(
		renderer: WebGLRenderer,
		time: number,
		view: CharacterView,
		economical: boolean,
	) {
		if (compact !== economical) {
			compact = economical;
			target.setSize(
				compact ? width / 2 : width,
				compact ? height / 2 : height,
			);
		}
		if (economical && parts.length && !previewRequested) {
			previewRequested = true;
			preparePreview();
		}
		if (preview)
			preview.mesh.geometry = economical ? preview.light : preview.full;
		actor.rotation.y = Math.sin(time * 0.52 - 4.8) * 0.76;
		if (view !== previousView) {
			previousView = view;
			for (const { mesh, original } of parts) {
				mesh.material =
					view === "clay" ? clay : view === "topology" ? wire : original;
			}
		}
		const oldTarget = renderer.getRenderTarget();
		const needsShadow = renderer.shadowMap.needsUpdate;
		renderer.setRenderTarget(target);
		renderer.render(scene, camera);
		renderer.setRenderTarget(oldTarget);
		renderer.shadowMap.needsUpdate = needsShadow;
	}

	return {
		texture: target.texture,
		get triangles() {
			return triangles;
		},
		setModel,
		render,
		dispose() {
			// Both views share the asset. The room owns its geometry, textures and materials.
			worker?.terminate();
			preview?.light.dispose();
			actor.clear();
			clay.dispose();
			wire.dispose();
			grid.dispose();
			target.dispose();
		},
	};
}
