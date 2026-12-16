import {
	Box3,
	type Group,
	Mesh,
	MeshBasicMaterial,
	MeshStandardMaterial,
	PointLight,
	SphereGeometry,
} from "three";

export function fitServerCabinet(cabinet: Group): void {
	const bounds = new Box3().setFromObject(cabinet);
	const scale = 1.91;
	cabinet.scale.setScalar(scale);
	cabinet.rotation.y = -0.1;
	cabinet.position.set(3.45, -0.015 - bounds.min.y * scale, -2.86);
	// The texture isolates the status LEDs, so no blue point light shines onto the room.
	cabinet.traverse((part) => {
		if (part instanceof Mesh && part.material instanceof MeshStandardMaterial)
			part.material.emissiveIntensity = 0.86;
	});
}

export function fitCaseLight(tower: Group): void {
	const glass = new Mesh(
		new SphereGeometry(0.011, 15, 9),
		new MeshBasicMaterial({ color: 0x74d7ff, toneMapped: false }),
	);
	glass.position.set(0.05, 0.426, 0.211);
	tower.add(glass);
	const interior = new PointLight(0x448dff, 0.5, 1.3, 2);
	interior.position.set(-0.05, 0.22, 0.43);
	tower.add(interior);
}
