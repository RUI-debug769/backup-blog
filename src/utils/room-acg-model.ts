import {
	AmbientLight,
	Box3,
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
	Vector3,
	type WebGLRenderer,
	WebGLRenderTarget,
} from "three";

export type CharacterView = "clay" | "topology" | "material";

export function roomCharacterPreview(width: number, height: number) {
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
	let triangles = 0;
	let previousView: CharacterView | undefined;

	function setModel(model: Group) {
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

	function render(renderer: WebGLRenderer, time: number, view: CharacterView) {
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
			actor.clear();
			clay.dispose();
			wire.dispose();
			grid.dispose();
			target.dispose();
		},
	};
}
