import {
	AdditiveBlending,
	BufferGeometry,
	CanvasTexture,
	Float32BufferAttribute,
	Points,
	ShaderMaterial,
	Vector4,
} from "three";

const glyphs = "0123456789{},·×";
const primes = [2n, 3n, 5n, 7n, 11n, 13n, 17n, 19n];
const symbols = "0S+=()*";

// Assign each symbol a positive exponent and encode a string using prime powers.
const sequence = `{${["0=0", "S0=0", "S0=S0", "0+0=0", "S0+0=S0"]
	.map((formula) =>
		[...formula]
			.reduce(
				(value, symbol, index) =>
					value * primes[index] ** BigInt(symbols.indexOf(symbol) + 1),
				1n,
			)
			.toString(),
	)
	.join(",")}}`;

function glyphTexture() {
	const canvas = document.createElement("canvas");
	canvas.width = canvas.height = 256;
	const context = canvas.getContext("2d");
	if (!context) throw new Error("Could not draw Gödel number glyphs");
	context.font = "600 46px monospace";
	context.textAlign = "center";
	context.textBaseline = "middle";
	context.fillStyle = "white";
	for (const [index, glyph] of [...glyphs].entries()) {
		context.fillText(
			glyph,
			32 + (index % 4) * 64,
			34 + Math.floor(index / 4) * 64,
		);
	}
	return new CanvasTexture(canvas);
}

const vertexShader = `
	uniform float clock;
	uniform float viewportHeight;
	uniform float frameAspect;
	uniform float pixelRatio;
	uniform float portrait;
	uniform vec4 wake;
	uniform vec4 tail;
	attribute vec4 signal;
	varying vec4 pixel;

	vec2 disturbance(vec2 point, vec4 trace) {
		vec2 delta = point - trace.xy;
		delta.x *= frameAspect;
		float radius = length(delta);
		float falloff = exp(-11.0 * radius * radius);
		vec2 direction = delta / max(0.13, radius);
		return trace.z * falloff * (direction * 0.12 + vec2(0.06 * trace.w, -0.034));
	}

	void main() {
		vec3 p = position;
		p.x += portrait * (-0.43 - 0.047 * p.y);
		p.y += portrait * 0.05;
		p.z -= portrait * 1.20;
		float wave = sin(p.y * 1.55 - p.z * 2.1 - clock * 0.77);
		float eddy = sin(p.x * 2.3 + p.y * 0.98 + clock * 0.61);
		p.x += wave * 0.125 + eddy * 0.065;
		p.z += wave * 0.25 + eddy * 0.105;
		p.y += eddy * 0.12;

		vec4 viewPosition = modelViewMatrix * vec4(p, 1.0);
		gl_Position = projectionMatrix * viewPosition;
		vec2 ndc = gl_Position.xy / gl_Position.w;
		vec2 ripple = disturbance(ndc, wake) + disturbance(ndc, tail) * 0.64;
		gl_Position.xy += ripple * gl_Position.w;
		float depth = max(0.55, -viewPosition.z);
		gl_PointSize = clamp(signal.y * viewportHeight / depth, 1.0, 49.0 * pixelRatio);
		float energy = min(1.0, length(ripple) * 9.0);
		pixel = vec4(signal.x, signal.z, signal.w, energy);
	}
`;

const fragmentShader = `
	uniform sampler2D atlas;
	varying vec4 pixel;
	void main() {
		vec2 coord = gl_PointCoord;
		float radius = length(coord - 0.5);
		float halo = pow(max(0.0, 1.0 - 2.0 * radius), 2.1);
		float ink = 0.0;
		if (pixel.x < 15.0) {
			vec2 cell = vec2(mod(pixel.x, 4.0), floor(pixel.x / 4.0));
			vec2 uv = vec2((cell.x + coord.x) * 0.25, 1.0 - (cell.y + coord.y) * 0.25);
			ink = texture2D(atlas, uv).a;
			halo *= 0.27;
		} else if (pixel.x < 15.5) {
			ink = 0.64 * (1.0 - smoothstep(0.05, 0.34, radius));
		}
		vec3 blue = vec3(0.24, 0.32, 0.99);
		vec3 cyan = vec3(0.17, 0.99, 0.94);
		vec3 color = mix(blue, cyan, pixel.z);
		color = mix(color, vec3(0.86, 0.96, 1.0), pixel.w * 0.68);
		float opacity = (ink + halo) * (pixel.y + pixel.w * 0.34) * 0.73;
		if (opacity < 0.006) discard;
		gl_FragColor = vec4(color, min(1.0, opacity));
	}
`;

export function godelStream(): {
	points: Points<BufferGeometry, ShaderMaterial>;
	uniforms: {
		atlas: { value: CanvasTexture<HTMLCanvasElement> };
		clock: { value: number };
		viewportHeight: { value: number };
		frameAspect: { value: number };
		pixelRatio: { value: number };
		portrait: { value: number };
		wake: { value: Vector4 };
		tail: { value: Vector4 };
	};
	setDensity(scale: number): void;
	dispose(): void;
} {
	const atlas = glyphTexture();
	const positions: number[] = [];
	const signals: number[] = [];
	let seed = 20261207;
	const random = () => {
		seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
		return seed / 4294967296;
	};

	// Keep consecutive digits on several ribbons so the encoding can be read.
	const sets = sequence.slice(1, -1).split(",");
	for (const [row, value] of sets.entries()) {
		const ribbon = `{${value}}`;
		for (const [column, glyph] of [...ribbon].entries()) {
			const x = -1.47 + column * 0.077 - row * 0.106;
			const y = 0.7 + row * 0.64 + Math.sin(column * 0.22 + row) * 0.095;
			const z = 3.18 - column * 0.034 - row * 0.095;
			positions.push(x, y, z);
			signals.push(glyphs.indexOf(glyph), 0.074, 0.83, 0.62 + row * 0.062);
		}
	}

	const ribbonCount = positions.length / 3;
	const dustCount = 9100;
	for (let i = 0; i < dustCount; i++) {
		const band = i % 3;
		const u = random();
		const across = random() - 0.5;
		const arch = Math.sin(Math.PI * u);
		const spread = 0.72 + arch * 0.75;
		const fold = Math.sin(u * 11.2 + band * 1.2);
		const x =
			-2.25 +
			u * 1.91 +
			across * 1.72 +
			band * 0.145 +
			arch * 0.22 +
			fold * 0.24;
		const y = 4.7 - u * 5.15 + across * 2.16 * spread;
		const z = 1.2 + 1.8 * arch + across * 1.5 + band * 0.19;
		const fleck = random() < 0.82;
		const mist = i % 8 === 0;
		const glyph = glyphs.indexOf(sequence[(i * 13 + band) % sequence.length]);
		const seam = Math.exp(
			-54 * (across - 0.27 * Math.sin(u * 13.7 + band)) ** 2,
		);
		positions.push(x, y, z);
		signals.push(
			mist ? 16 : fleck ? 15 : glyph,
			0.006 + random() * (mist ? 0.17 : fleck ? 0.015 : 0.052),
			mist ? 0.04 + 0.09 * seam : 0.21 + 0.46 * random() + 0.29 * seam,
			Math.min(1, seam * 0.87 + random() * 0.23),
		);
	}

	const geometry = new BufferGeometry();
	geometry.setAttribute("position", new Float32BufferAttribute(positions, 3));
	geometry.setAttribute("signal", new Float32BufferAttribute(signals, 4));
	const uniforms = {
		atlas: { value: atlas },
		clock: { value: 0 },
		viewportHeight: { value: 1 },
		frameAspect: { value: 1 },
		pixelRatio: { value: 1 },
		portrait: { value: 0 },
		wake: { value: new Vector4() },
		tail: { value: new Vector4() },
	};
	const material = new ShaderMaterial({
		uniforms,
		vertexShader,
		fragmentShader,
		blending: AdditiveBlending,
		transparent: true,
		depthWrite: false,
	});
	const points = new Points(geometry, material);
	points.frustumCulled = false;
	points.renderOrder = 1;

	return {
		points,
		uniforms,
		setDensity(scale: number) {
			geometry.setDrawRange(0, ribbonCount + Math.round(dustCount * scale));
		},
		dispose: () => atlas.dispose(),
	};
}
