import {
	BoxGeometry,
	BufferGeometry,
	EdgesGeometry,
	LineBasicMaterial,
	LineSegments,
	Mesh,
	MeshStandardMaterial,
	type Group,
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

export function line(
	parent: Group,
	points: Position[],
	color: number,
	opacity: number,
) {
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
) {
	const geometry = bevel
		? new RoundedBoxGeometry(
				...size,
				1,
				Math.min(bevel, Math.min(...size) * 0.34),
			)
		: new BoxGeometry(...size);
	const material =
		typeof fill === "number"
			? new MeshStandardMaterial({
					color: fill,
					roughness: 0.44,
					metalness: 0.12,
				})
			: fill;
	const body = new Mesh(geometry, material);
	body.castShadow = body.receiveShadow = true;
	const edges = new LineSegments(
		new EdgesGeometry(geometry),
		new LineBasicMaterial({ color: edge, transparent: true, opacity }),
	);
	body.position.set(...at);
	body.add(edges);
	parent.add(body);
	return body;
}
