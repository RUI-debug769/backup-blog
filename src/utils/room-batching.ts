import {
	type BufferGeometry,
	type Group,
	InstancedMesh,
	Matrix4,
	Mesh,
	SkinnedMesh,
} from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

export function batchRoomProp(prop: Group): void {
	prop.updateWorldMatrix(true, true);
	const inverse = prop.matrixWorld.clone().invert();
	const relative = new Matrix4();
	const batches = new Map<string, Mesh[]>();
	prop.traverseVisible((part) => {
		if (
			!(part instanceof Mesh) ||
			part instanceof InstancedMesh ||
			part instanceof SkinnedMesh ||
			part.children.length ||
			Array.isArray(part.material) ||
			part.material.transparent ||
			part.geometry.morphAttributes.position ||
			part.geometry.drawRange.start !== 0 ||
			part.geometry.drawRange.count !== Number.POSITIVE_INFINITY ||
			part.matrixWorld.determinant() <= 0
		)
			return;

		const geometry: BufferGeometry = part.geometry;
		const layout = Object.keys(geometry.attributes)
			.sort()
			.map((name) => {
				const attr = geometry.getAttribute(name);
				return [
					name,
					attr.array.constructor.name,
					attr.itemSize,
					attr.normalized,
					"gpuType" in attr ? attr.gpuType : "",
				].join(":");
			})
			.join(",");
		const key = [
			part.material.id,
			part.castShadow,
			part.receiveShadow,
			part.renderOrder,
			part.layers.mask,
			!!part.geometry.index,
			layout,
		].join("/");
		const batch = batches.get(key) ?? [];
		if (!batches.has(key)) batches.set(key, batch);
		batch.push(part);
	});

	const replaced = new Set<BufferGeometry>();
	for (const batch of batches.values()) {
		if (batch.length < 2) continue;
		const parts = batch.map((part) =>
			part.geometry
				.clone()
				.applyMatrix4(relative.multiplyMatrices(inverse, part.matrixWorld)),
		);
		const geometry = mergeGeometries(parts);
		for (const part of parts) part.dispose();
		if (!geometry) continue;

		const first = batch[0];
		const combined = new Mesh(geometry, first.material);
		combined.layers.mask = first.layers.mask;
		combined.castShadow = first.castShadow;
		combined.receiveShadow = first.receiveShadow;
		combined.renderOrder = first.renderOrder;
		for (const part of batch) {
			replaced.add(part.geometry);
			part.removeFromParent();
		}
		prop.add(combined);
	}

	prop.traverse((part) => {
		if (part instanceof Mesh) replaced.delete(part.geometry);
	});
	for (const geometry of replaced) geometry.dispose();
}
