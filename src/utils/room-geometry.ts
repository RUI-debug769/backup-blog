import {
	BoxGeometry,
	BufferGeometry,
	EdgesGeometry,
	type Group,
	LineBasicMaterial,
	LineSegments,
	Mesh,
	MeshStandardMaterial,
	type Object3D,
	Vector3,
} from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";

export type Position = [number, number, number];

export const palette = {
	air: 0x09141e,
	shadow: 0x292e2b,
	furniture: 0x3e4b45,
	detail: 0x68736a,
	structure: 0x417c91,
	outline: 0x65b6c1,
	neon: 0x62f9e5,
	signal: 0x7fbeff,
};

// Matching boxes in one room can share static vertex buffers. Scene disposal
// already deduplicates the geometries attached to the scene graph.
const roomBoxes = new WeakMap<
	Object3D,
	Map<string, { faces: BufferGeometry; edges: EdgesGeometry }>
>();

export function line(
	parent: Group,
	points: Position[],
	color: number,
	opacity: number,
): LineSegments<BufferGeometry, LineBasicMaterial> {
	const geometry = new BufferGeometry().setFromPoints(
		points.map((point) => new Vector3(...point)),
	);
	const material = new LineBasicMaterial({ color, transparent: true, opacity });
	const object = new LineSegments(geometry, material);
	parent.add(object);
	return object;
}

export function box(
	parent: Object3D,
	at: Position,
	size: Position,
	fill: number | MeshStandardMaterial = palette.furniture,
	edge: number = palette.outline,
	opacity = 0.46,
	bevel = 0.018,
): Mesh<BufferGeometry, MeshStandardMaterial> {
	let room = parent;
	while (room.parent) room = room.parent;
	let cache = roomBoxes.get(room);
	if (!cache) {
		cache = new Map();
		roomBoxes.set(room, cache);
	}
	const key = `${size.join(",")},${bevel}`;
	let geometry = cache.get(key);
	if (!geometry) {
		const faces = bevel
			? new RoundedBoxGeometry(
					...size,
					1,
					Math.min(bevel, Math.min(...size) * 0.34),
				)
			: new BoxGeometry(...size);
		geometry = { faces, edges: new EdgesGeometry(faces) };
		cache.set(key, geometry);
	}
	const material =
		typeof fill === "number"
			? new MeshStandardMaterial({
					color: fill,
					roughness: 0.44,
					metalness: 0.12,
				})
			: fill;
	const body = new Mesh(geometry.faces, material);
	body.castShadow = body.receiveShadow = true;
	const edges = new LineSegments(
		geometry.edges,
		new LineBasicMaterial({ color: edge, transparent: true, opacity }),
	);
	body.position.set(...at);
	body.add(edges);
	parent.add(body);
	return body;
}
