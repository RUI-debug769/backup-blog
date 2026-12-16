import {
	CanvasTexture,
	Group,
	LatheGeometry,
	Mesh,
	MeshPhysicalMaterial,
	MeshStandardMaterial,
	PlaneGeometry,
	ShaderMaterial,
	SRGBColorSpace,
	type Texture,
	TextureLoader,
	TorusGeometry,
	Vector2,
} from "three";
import { box, type Position, palette } from "./room-geometry";

export function deskMug(desk: Group): { applyArt(image: Texture): void } {
	const mug = new Group();
	mug.position.set(-2.11, 1.471, 0.55);
	mug.rotation.y = 0.38;
	// The room uses two scene units per metre. This gives an 86 × 96 mm cup.
	mug.scale.set(0.5, 0.58, 0.5);
	desk.add(mug);

	const porcelain = new MeshPhysicalMaterial({
		color: 0xe8dcda,
		roughness: 0.39,
		clearcoat: 0.31,
		clearcoatRoughness: 0.25,
		metalness: 0,
	});
	const pink = new MeshPhysicalMaterial({
		color: 0xcd7991,
		roughness: 0.37,
		clearcoat: 0.32,
		clearcoatRoughness: 0.24,
	});
	const profile = [
		[0, 0.008],
		[0.115, 0.008],
		[0.136, 0],
		[0.149, 0.009],
		[0.16, 0.035],
		[0.172, 0.31],
		[0.171, 0.33],
		[0.161, 0.33],
		[0.152, 0.093],
		[0.142, 0.06],
		[0, 0.06],
	].map(([radius, height]) => new Vector2(radius, height));
	const geometry = new LatheGeometry(profile, 64, -Math.PI);
	const uv = geometry.getAttribute("uv");
	for (let i = 0; i < uv.count; i++) {
		const ring = i % profile.length;
		uv.setY(i, ring <= 6 ? profile[ring].y / 0.33 : 1);
	}
	const body = new Mesh(geometry, porcelain);
	const handle = new Mesh(new TorusGeometry(0.092, 0.023, 12, 32), pink);
	handle.position.set(0.181, 0.175, 0);
	handle.scale.set(0.92, 1.1, 1);
	handle.castShadow =
		handle.receiveShadow =
		body.castShadow =
		body.receiveShadow =
			true;
	mug.add(body, handle);

	// A tight ambient contact term complements the longer shadow cast by the pendant.
	const contact = new Mesh(
		new PlaneGeometry(0.275, 0.23),
		new ShaderMaterial({
			transparent: true,
			depthWrite: false,
			vertexShader: `
			varying vec2 contactUV;
			void main() {
				contactUV = uv;
				gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
			}
		`,
			fragmentShader: `
			varying vec2 contactUV;
			void main() {
				float radius = length((contactUV - vec2(.48, .5)) * 2.0);
				float falloff = (1.0 - smoothstep(.30, .94, radius));
				gl_FragColor = vec4(.013, .012, .013, .29 * falloff);
			}
		`,
		}),
	);
	contact.rotation.x = -Math.PI / 2;
	contact.position.set(mug.position.x + 0.008, 1.4718, mug.position.z);
	desk.add(contact);

	return {
		applyArt(image: Texture) {
			const canvas = document.createElement("canvas");
			canvas.width = 1024;
			canvas.height = 512;
			const ctx = canvas.getContext("2d");
			const pixels = image.image;
			if (!ctx || !(pixels instanceof HTMLImageElement)) {
				image.dispose();
				return;
			}
			ctx.fillStyle = "#eddfde";
			ctx.fillRect(0, 0, canvas.width, canvas.height);
			ctx.drawImage(pixels, 287, 51, 450, 414);
			const wrap = new CanvasTexture(canvas);
			wrap.colorSpace = SRGBColorSpace;
			wrap.anisotropy = 4;
			porcelain.map = wrap;
			porcelain.color.set(0xffffff);
			porcelain.needsUpdate = true;
			image.dispose();
		},
	};
}

export function wallPosters(
	room: Group,
): { frame: Group; paper: MeshStandardMaterial }[] {
	const placements: { at: Position; size: [number, number]; angle: number }[] =
		[
			{ at: [1.54, 3.07, -3.64], size: [1.5, 0.85], angle: 0.028 },
			{ at: [-2.1, 3.71, -3.64], size: [1.28, 0.72], angle: -0.031 },
			{ at: [-3.76, 3.7, -3.64], size: [1.38, 0.78], angle: 0.018 },
		];
	return placements.map(({ at, size, angle }) => {
		const frame = new Group();
		frame.position.set(...at);
		frame.rotation.z = angle;
		frame.visible = false;
		room.add(frame);
		const [w, h] = size;
		box(
			frame,
			[0, 0, 0],
			[w + 0.032, h + 0.032, 0.021],
			0x4a454a,
			palette.outline,
			0.6,
			0.003,
		);
		const paper = new MeshStandardMaterial({
			color: 0xbcc1c8,
			roughness: 0.86,
			emissive: 0x777d86,
			emissiveIntensity: 0.37,
		});
		const artwork = new Mesh(new PlaneGeometry(w, h), paper);
		artwork.position.z = 0.013;
		artwork.receiveShadow = true;
		frame.add(artwork);
		return { frame, paper };
	});
}

export async function loadRoomPrint(
	url: string | undefined,
	signal: AbortSignal,
	apply: (image: Awaited<ReturnType<TextureLoader["loadAsync"]>>) => void,
): Promise<boolean> {
	if (!url) return false;
	let objectUrl: string | undefined;
	try {
		const response = await fetch(url, { signal });
		if (!response.ok) return false;
		objectUrl = URL.createObjectURL(await response.blob());
		const texture = await new TextureLoader().loadAsync(objectUrl);
		if (signal.aborted) {
			texture.dispose();
			return false;
		}
		texture.colorSpace = SRGBColorSpace;
		texture.anisotropy = 4;
		apply(texture);
		return true;
	} catch {
		return false;
	} finally {
		if (objectUrl) URL.revokeObjectURL(objectUrl);
	}
}
