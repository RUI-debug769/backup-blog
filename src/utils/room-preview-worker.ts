import { MeshoptSimplifier } from "three/addons/libs/meshopt_simplifier.module.js";

self.onmessage = async (
	event: MessageEvent<{ indices: Uint32Array; positions: Float32Array }>,
) => {
	await MeshoptSimplifier.ready;
	const { indices, positions } = event.data;
	const target = Math.floor(indices.length / 12) * 3;
	const [preview] = MeshoptSimplifier.supported
		? MeshoptSimplifier.simplify(indices, positions, 3, target, 0.003)
		: [];
	if (preview && preview.length < indices.length)
		postMessage(preview, { transfer: [preview.buffer] });
	else postMessage(null);
};
