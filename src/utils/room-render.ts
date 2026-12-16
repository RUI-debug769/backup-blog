import {
	AdditiveBlending,
	BufferGeometry,
	Color,
	DataTexture,
	EdgesGeometry,
	Float32BufferAttribute,
	Frustum,
	HemisphereLight,
	LineBasicMaterial,
	LineSegments,
	Matrix4,
	Mesh,
	MeshStandardMaterial,
	type Object3D,
	type PerspectiveCamera,
	PlaneGeometry,
	PointLight,
	RepeatWrapping,
	ShaderMaterial,
	SpotLight,
	SRGBColorSpace,
	TextureLoader,
	Vector2,
	Vector4,
} from "three";

export const pendantPosition = [1.69, 3.78, -1.18] as const;

export function roomLighting(room: Object3D): SpotLight {
	const ceiling = new SpotLight(0xffdbb5, 74, 10, 0.75, 0.8);
	ceiling.position.set(...pendantPosition);
	ceiling.target.position.set(0.26, 1.05, -0.64);
	ceiling.castShadow = true;
	ceiling.shadow.mapSize.set(1536, 1536);
	ceiling.shadow.camera.near = 0.18;
	ceiling.shadow.bias = -0.0005;
	ceiling.shadow.normalBias = 0.017;
	ceiling.shadow.radius = 2.5;

	const monitorGlow = new PointLight(0xb6ccdf, 3.7, 4.2);
	monitorGlow.position.set(-0.25, 2.54, -0.94);
	const wallWash = new PointLight(0x83989b, 4, 5.5);
	wallWash.position.set(0.75, 3.36, -2.67);
	const leftBounce = new PointLight(0xb6bab7, 8.5, 8);
	leftBounce.position.set(-3.19, 2.6, 1.75);
	const rightBounce = new PointLight(0xbfc4cc, 3.1, 5.5);
	rightBounce.position.set(2.84, 3.13, -0.88);
	const ambient = new HemisphereLight(0xafb3b2, 0x635951, 0.91);
	room.add(
		ambient,
		ceiling,
		ceiling.target,
		monitorGlow,
		wallWash,
		leftBounce,
		rightBounce,
	);
	return ceiling;
}

export function roomSurfaces(
	root: HTMLElement,
	redraw: () => void,
	signal: AbortSignal,
): RoomSurfaces {
	const plaster = new MeshStandardMaterial({
		color: 0x535958,
		roughness: 0.99,
	});
	const ceiling = new MeshStandardMaterial({
		color: 0x4b4f4e,
		roughness: 0.96,
	});
	const planks = new MeshStandardMaterial({ color: 0x8e8277, roughness: 0.78 });
	const oak = new MeshStandardMaterial({ color: 0x9a7f64, roughness: 0.73 });
	const walnut = new MeshStandardMaterial({ color: 0x8b705c, roughness: 0.76 });
	const loader = new TextureLoader();
	const sources = [
		{
			url: root.dataset.wall,
			coatings: [
				[plaster, 2.85, 1.8, 0.015],
				[ceiling, 2.6, 2, 0.009],
			],
		},
		{ url: root.dataset.floor, coatings: [[planks, 4.1, 3.4, 0.033]] },
		{
			url: root.dataset.wood,
			coatings: [
				[oak, 1.28, 0.78, 0.012],
				[walnut, 0.83, 1.25, 0.012],
			],
		},
	] satisfies {
		url: string | undefined;
		coatings: [MeshStandardMaterial, number, number, number][];
	}[];
	// Match the shader variant of the real textures from the first compile.
	// White color and constant height leave these materials untextured in appearance.
	const neutral = new DataTexture(Uint8Array.of(255, 255, 255, 255), 1, 1);
	neutral.colorSpace = SRGBColorSpace;
	neutral.needsUpdate = true;
	let neutralUsers = 0;
	for (const { coatings } of sources) {
		for (const [material, , , bump] of coatings) {
			material.map = material.bumpMap = neutral;
			material.bumpScale = bump;
			neutralUsers++;
		}
	}
	root.dataset.surfaces = "loading";
	const ready = Promise.all(
		sources.map(async ({ url, coatings }) => {
			if (!url) return false;
			let imageUrl: string | undefined;
			try {
				const response = await fetch(url, { signal });
				if (!response.ok) return false;
				imageUrl = URL.createObjectURL(await response.blob());
				const texture = await loader.loadAsync(imageUrl);
				if (signal.aborted) {
					texture.dispose();
					return false;
				}
				texture.colorSpace = SRGBColorSpace;
				texture.wrapS = texture.wrapT = RepeatWrapping;
				texture.anisotropy = 4;
				for (const [i, [material, u, v]] of coatings.entries()) {
					const map = i ? texture.clone() : texture;
					map.repeat.set(u, v);
					material.map = material.bumpMap = map;
					if (--neutralUsers === 0) neutral.dispose();
				}
				redraw();
				return true;
			} catch {
				return false;
			} finally {
				if (imageUrl) URL.revokeObjectURL(imageUrl);
			}
		}),
	).then((loaded) => {
		if (!signal.aborted)
			root.dataset.surfaces = loaded.every(Boolean) ? "ready" : "fallback";
	});
	return { plaster, ceiling, planks, oak, walnut, ready };
}

export type RoomSurfaces = Record<
	"plaster" | "ceiling" | "planks" | "oak" | "walnut",
	MeshStandardMaterial
> & { ready: Promise<void> };

export function roomSurvey(
	room: Object3D,
	scan: ReturnType<typeof roomWireScan>,
): void {
	const material = new ShaderMaterial({
		uniforms: { viewport: scan.viewport, probe: scan.probe },
		transparent: true,
		depthWrite: false,
		blending: AdditiveBlending,
		vertexShader: `
			varying vec2 surface;
			varying float range;
			void main() {
				surface = position.xy;
				vec4 viewPosition = modelViewMatrix * vec4(position, 1.0);
				range = length(viewPosition.xyz);
				gl_Position = projectionMatrix * viewPosition;
			}
		`,
		fragmentShader: `
			uniform vec2 viewport;
			uniform vec4 probe;
			varying vec2 surface;
			varying float range;
			void main() {
				vec2 cell = surface * 8.0;
				vec2 pixel = fwidth(cell);
				vec2 offset = abs(fract(cell) - 0.5);
				float points = 1.0 - smoothstep(0.035, 0.065 + length(pixel) * 0.55, length(offset));
				float haze = smoothstep(0.13, 0.88, sin(surface.x * 1.83 + surface.y * 2.31) * 0.5 + 0.5);
				float coverage = 1.0 - smoothstep(0.07, 0.23, max(pixel.x, pixel.y));
				float alpha = points * coverage * (0.01 + 0.078 * haze) * (1.0 - smoothstep(4.2, 13.0, range));
				vec2 grid = surface * 4.0;
				vec2 gridPixel = max(fwidth(grid), vec2(.0002));
				vec2 lineDistance = abs(fract(grid - .5) - .5) / gridPixel;
				float stripes = 1.0 - smoothstep(.23, 1.15, min(lineDistance.x, lineDistance.y));
				float probeDistance = length(gl_FragCoord.xy - probe.xy * viewport);
				float mask = 1.0 - smoothstep(probe.w * .45, probe.w, probeDistance);
				float lit = stripes * mask * probe.z * .68;
				gl_FragColor = vec4(mix(vec3(.19, .51, .55), vec3(.34, .9, 1.0), mask * probe.z), alpha + lit);
			}
		`,
	});
	const rear = new Mesh(new PlaneGeometry(9.93, 4.49), material);
	rear.position.set(0, 2.25, -3.655);
	const left = new Mesh(new PlaneGeometry(7.34, 4.49), material);
	left.position.set(-4.962, 2.25, 0.015);
	left.rotation.y = Math.PI / 2;
	const floor = new Mesh(new PlaneGeometry(9.94, 7.29), material);
	floor.position.set(0, -0.009, 0);
	floor.rotation.x = -Math.PI / 2;
	const right = left.clone();
	right.position.x = 4.962;
	right.rotation.y = -Math.PI / 2;
	room.add(rear, left, right, floor);
}

export function roomWireScan(room: Object3D): {
	viewport: { value: Vector2 };
	probe: { value: Vector4 };
	outline(model: Object3D): void;
	updateVisibility(camera: PerspectiveCamera): void;
} {
	const viewport = { value: new Vector2(1, 1) };
	const probe = { value: new Vector4(0.5, 0.5, 0, 150) };
	const outlines: LineSegments[] = [];
	const strokes = new Map<string, ShaderMaterial>();
	const scanFrustum = new Frustum();
	const projection = new Matrix4();
	let active = false;

	function useScan(object: Object3D) {
		if (
			!(object instanceof LineSegments) ||
			!(object.material instanceof LineBasicMaterial)
		)
			return;
		const previous = object.material;
		const { r, g, b } = previous.color;
		const opacity = Math.min(1, 0.45 + previous.opacity);
		const key = `${r},${g},${b},${opacity}`;
		let material = strokes.get(key);
		if (!material) {
			const color = previous.color.clone().lerp(new Color(0x60eadd), 0.73);
			material = new ShaderMaterial({
				uniforms: {
					viewport,
					probe,
					stroke: { value: color },
					opacity: { value: opacity },
				},
				vertexShader: `
				void main() {
					gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
					// Lift the survey lines a fraction above the corresponding surface.
					gl_Position.z -= 0.0002 * gl_Position.w;
				}
			`,
				fragmentShader: `
				uniform vec2 viewport;
				uniform vec4 probe;
				uniform vec3 stroke;
				uniform float opacity;
				void main() {
					float distanceToProbe = length(gl_FragCoord.xy - probe.xy * viewport);
					float mask = 1.0 - smoothstep(probe.w * 0.37, probe.w, distanceToProbe);
					float visibility = mask * probe.z * opacity;
					if (visibility < 0.015) discard;
					gl_FragColor = vec4(stroke, visibility);
					#include <colorspace_fragment>
				}
			`,
				transparent: true,
				depthWrite: false,
				blending: AdditiveBlending,
			});
			strokes.set(key, material);
		}
		object.material = material;
		previous.dispose();
		object.visible = false;
		outlines.push(object);
	}
	room.traverse(useScan);

	return {
		viewport,
		probe,
		outline(model: Object3D) {
			model.updateWorldMatrix(true, true);
			const inverse = model.matrixWorld.clone().invert();
			const relative = new Matrix4();
			const points: number[] = [];
			model.traverseVisible((part) => {
				if (!(part instanceof Mesh)) return;
				const edges = new EdgesGeometry(part.geometry, 36);
				edges.applyMatrix4(
					relative.multiplyMatrices(inverse, part.matrixWorld),
				);
				const position = edges.getAttribute("position");
				for (let i = 0; i < position.count; i++)
					points.push(position.getX(i), position.getY(i), position.getZ(i));
				edges.dispose();
			});
			if (!points.length) return;
			const geometry = new BufferGeometry().setAttribute(
				"position",
				new Float32BufferAttribute(points, 3),
			);
			const lines = new LineSegments(
				geometry,
				new LineBasicMaterial({ color: 0x70bdde, opacity: 0.54 }),
			);
			model.add(lines);
			useScan(lines);
		},
		updateVisibility(camera: PerspectiveCamera) {
			const { x, y, z, w } = probe.value;
			if (z < 0.015) {
				if (!active) return;
				active = false;
				for (const outline of outlines) outline.visible = false;
				return;
			}
			active = true;
			// Cull outlines outside the probe's pixel bounds before submitting them.
			// The fragment mask still defines the exact circular edge and falloff.
			const sx = viewport.value.x / (2 * (w + 2));
			const sy = viewport.value.y / (2 * (w + 2));
			projection
				.set(
					sx,
					0,
					0,
					sx * (1 - 2 * x),
					0,
					sy,
					0,
					sy * (1 - 2 * y),
					0,
					0,
					1,
					0,
					0,
					0,
					0,
					1,
				)
				.multiply(camera.projectionMatrix)
				.multiply(camera.matrixWorldInverse);
			scanFrustum.setFromProjectionMatrix(projection);
			for (const outline of outlines)
				outline.visible = scanFrustum.intersectsObject(outline);
		},
	};
}
