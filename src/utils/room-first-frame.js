// Room depth and color are baked from the same camera as the detailed scene.
const vertexSource = `#version 300 es
	precision highp usampler2D;
	uniform usampler2D roomDepth;
	uniform ivec2 grid;
	uniform vec3 side, up, forward;
	uniform vec2 shift, projection, bakedView;
	out vec2 uv;
	out vec3 position;

	void main() {
		ivec2 at = ivec2(gl_VertexID % grid.x, gl_VertexID / grid.x);
		uv = vec2(at) / vec2(grid - 1);
		float depth = float(texelFetch(roomDepth, at, 0).r) / 256.;
		position = vec3((uv * 2. - 1.) * bakedView * depth, depth);
		vec3 p = position - vec3(shift, 0.);
		float distance = dot(p, forward);
		gl_Position = vec4(vec2(dot(p, side), dot(p, up)) * projection, distance * 1.005 - .16, distance);
	}`;

const fragmentSource = `#version 300 es
	precision mediump float;
	in vec2 uv;
	in vec3 position;
	uniform sampler2D albedo;
	uniform sampler2D screens;
	uniform vec4 screenArea;
	uniform float screenFrame;
	uniform vec2 pointer, viewport;
	out vec4 color;

	void main() {
		vec2 imageUV = vec2(uv.x, 1. - uv.y);
		vec3 rgb = texture(albedo, imageUV).rgb;
		if (screenFrame >= 0.) {
			vec2 patchUV = (imageUV - screenArea.xy) / screenArea.zw;
			if (all(greaterThanEqual(patchUV, vec2(0.))) && all(lessThanEqual(patchUV, vec2(1.)))) {
				vec2 tiles = vec2(3., 2.);
				vec2 tile = vec2(mod(screenFrame, tiles.x), floor(screenFrame / tiles.x));
				vec2 inset = .5 * tiles / vec2(textureSize(screens, 0));
				vec4 overlay = texture(screens, (tile + clamp(patchUV, inset, 1. - inset)) / tiles);
				rgb = rgb * (1. - overlay.a) + overlay.rgb;
			}
		}
		vec2 offset = (gl_FragCoord.xy - pointer) / viewport.y;
		// The pointer sentinel is uniform across the draw. Away from the room,
		// avoid grid derivatives without branching per pixel.
		if (pointer.x >= 0.) {
			float glow = 1. - smoothstep(.02, .17, length(offset));
			vec3 axis = abs(normalize(cross(dFdx(position), dFdy(position))));
			vec3 cell = abs(fract(position * 2. + .5) - .5);
			vec3 width = max(fwidth(position * 2.), vec3(.012));
			vec3 stripe = 1. - smoothstep(vec3(.008), width * .8, cell);
			vec2 planar = axis.y > axis.x && axis.y > axis.z ? stripe.xz : axis.x > axis.z ? stripe.yz : stripe.xy;
			rgb += vec3(.09, .79, .92) * max(planar.x, planar.y) * glow * .5;
		}
		color = vec4(rgb, 1.);
	}`;

function createProgram(gl) {
	const compile = (type, source) => {
		const shader = gl.createShader(type);
		gl.shaderSource(shader, source);
		gl.compileShader(shader);
		return shader;
	};
	const program = gl.createProgram();
	const vertex = compile(gl.VERTEX_SHADER, vertexSource);
	const fragment = compile(gl.FRAGMENT_SHADER, fragmentSource);
	gl.attachShader(program, vertex);
	gl.attachShader(program, fragment);
	gl.linkProgram(program);
	gl.deleteShader(vertex);
	gl.deleteShader(fragment);
	return program;
}

function makeStrip(width, height) {
	const strip = new Uint16Array((height - 1) * (width * 2 + 2) - 2);
	let next = 0;
	for (let row = 0; row < height - 1; row++) {
		if (row) strip[next++] = row * width;
		for (let column = 0; column < width; column++) {
			strip[next++] = row * width + column;
			strip[next++] = (row + 1) * width + column;
		}
		if (row < height - 2) strip[next++] = (row + 2) * width - 1;
	}
	return strip;
}

function createTexture(gl, unit, filter) {
	const texture = gl.createTexture();
	gl.activeTexture(unit);
	gl.bindTexture(gl.TEXTURE_2D, texture);
	gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter);
	gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter);
	gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
	gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
	return texture;
}

// Undo the Paeth predictor. The payload stores low and high bytes separately
// so gzip can compress the sparse high bytes without changing depth precision.
function unpackDepth(packed, offset, columns, rows) {
	const count = columns * rows;
	const bytes = new Uint8Array(packed, offset);
	const depths = new Uint16Array(count);
	for (let y = 0; y < rows; y++) {
		for (let x = 0; x < columns; x++) {
			const i = y * columns + x;
			const left = x ? depths[i - 1] : 0;
			const up = y ? depths[i - columns] : 0;
			const corner = x && y ? depths[i - columns - 1] : 0;
			const leftError = Math.abs(up - corner);
			const upError = Math.abs(left - corner);
			const cornerError = Math.abs(left + up - 2 * corner);
			const estimate =
				leftError <= upError && leftError <= cornerError
					? left
					: upError <= cornerError
						? up
						: corner;
			const delta = bytes[i] | (bytes[i + count] << 8);
			depths[i] = estimate + ((delta >>> 1) ^ -(delta & 1));
		}
	}
	return depths;
}

async function decodeScreens(bytes) {
	if (!bytes || bytes.byteLength <= 12) return null;
	// The crop is in the baked camera's pixel coordinates. The WebP contains
	// six tiles of only the pixels that change across the four displays.
	const header = new DataView(bytes);
	const imageWidth = header.getUint16(0, true);
	const imageHeight = header.getUint16(2, true);
	const left = header.getUint16(4, true);
	const top = header.getUint16(6, true);
	const width = header.getUint16(8, true);
	const height = header.getUint16(10, true);
	if (
		!width ||
		!height ||
		left + width > imageWidth ||
		top + height > imageHeight
	)
		return null;
	const atlas = await createImageBitmap(new Blob([bytes.slice(12)]), {
		premultiplyAlpha: "premultiply",
	});
	if (atlas.width !== width * 3 || atlas.height !== height * 2) {
		atlas.close();
		return null;
	}
	return {
		atlas,
		x: left / imageWidth,
		y: top / imageHeight,
		width: width / imageWidth,
		height: height / imageHeight,
	};
}

// Reuse the preview context. CPU rasterization of the full desktop scene
// can block input for seconds even when the network is fast.
function usesSoftwareRendering(gl) {
	try {
		const info = gl.getExtension("WEBGL_debug_renderer_info");
		return (
			info &&
			/swiftshader|llvmpipe|softpipe|software rasterizer|microsoft basic render/i.test(
				gl.getParameter(info.UNMASKED_RENDERER_WEBGL),
			)
		);
	} catch {
		// Browsers may restrict renderer information.
		return false;
	}
}

async function showFirstFrame(root, canvas, seed) {
	const gl = canvas.getContext("webgl2", { alpha: false, antialias: false });
	if (!gl) return;
	if (
		!seed.portrait &&
		document.documentElement.classList.contains("room-preview-only") &&
		usesSoftwareRendering(gl)
	) {
		document.documentElement.classList.add("room-light");
		return;
	}

	// Compile the small program while the payload travels over the network.
	const program = createProgram(gl);
	const packed = await seed.data;
	if (
		!packed ||
		!root.isConnected ||
		["ready", "still", "fallback"].includes(root.dataset.render) ||
		!gl.getProgramParameter(program, gl.LINK_STATUS)
	) {
		gl.deleteProgram(program);
		return;
	}

	const header = new DataView(packed);
	const columns = header.getUint16(0, true);
	const rows = header.getUint16(2, true);
	const imageSize = header.getUint32(4, true);
	const depthStart = 8 + imageSize;
	const depthEnd = depthStart + columns * rows * 2;
	if (
		columns < 2 ||
		rows < 2 ||
		columns * rows > 65535 ||
		depthEnd !== packed.byteLength
	) {
		gl.deleteProgram(program);
		return;
	}
	const depth = unpackDepth(packed, depthStart, columns, rows);
	const decodedScreens = seed.screens.then(decodeScreens).catch(() => null);
	const abandonScreens = () =>
		void decodedScreens.then((screen) => screen?.atlas.close());
	let bitmap;
	try {
		bitmap = await createImageBitmap(new Blob([packed.slice(8, depthStart)]));
	} catch (error) {
		gl.deleteProgram(program);
		abandonScreens();
		throw error;
	}
	if (
		!root.isConnected ||
		["ready", "still", "fallback"].includes(root.dataset.render)
	) {
		bitmap.close();
		gl.deleteProgram(program);
		abandonScreens();
		return;
	}
	gl.useProgram(program);
	const uniforms = Object.fromEntries(
		[
			"grid",
			"side",
			"up",
			"forward",
			"shift",
			"projection",
			"bakedView",
			"pointer",
			"viewport",
			"albedo",
			"roomDepth",
			"screens",
			"screenArea",
			"screenFrame",
		].map((name) => [name, gl.getUniformLocation(program, name)]),
	);
	gl.uniform2i(uniforms.grid, columns, rows);
	const imageTexture = createTexture(gl, gl.TEXTURE0, gl.LINEAR);
	gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, bitmap);
	bitmap.close();
	gl.uniform1i(uniforms.albedo, 0);
	gl.uniform1f(uniforms.screenFrame, -1);
	const depthTexture = createTexture(gl, gl.TEXTURE1, gl.NEAREST);
	gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
	gl.texImage2D(
		gl.TEXTURE_2D,
		0,
		gl.R16UI,
		columns,
		rows,
		0,
		gl.RED_INTEGER,
		gl.UNSIGNED_SHORT,
		depth,
	);
	gl.uniform1i(uniforms.roomDepth, 1);
	const strip = makeStrip(columns, rows);
	const elements = gl.createBuffer();
	gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, elements);
	gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, strip, gl.STATIC_DRAW);
	gl.enable(gl.DEPTH_TEST);
	gl.clearColor(0.021, 0.029, 0.033, 1);

	const aspect = seed.portrait ? 390 / 844 : 1.6;
	const fov = Math.tan(((seed.portrait ? 67 : 53) * Math.PI) / 360);
	gl.uniform2f(uniforms.bakedView, fov * aspect, fov);
	const reduced =
		matchMedia("(prefers-reduced-motion: reduce)").matches ||
		document.documentElement.classList.contains("motion-reduced");
	const pointers = { x: -10000, y: -10000, yaw: 0, pitch: 0 };
	let frame = 0;
	function redraw() {
		const width = root.clientWidth || innerWidth;
		const height = root.clientHeight || innerHeight;
		if (!width || !height) return;
		const ratio = Math.min(devicePixelRatio, 1);
		const pixelWidth = Math.round(width * ratio);
		const pixelHeight = Math.round(height * ratio);
		if (canvas.width !== pixelWidth || canvas.height !== pixelHeight) {
			canvas.width = pixelWidth;
			canvas.height = pixelHeight;
		}
		gl.viewport(0, 0, pixelWidth, pixelHeight);
		const projection = (Math.max(1, width / height / aspect) * 1.014) / fov;
		const { x, y, yaw, pitch } = pointers;
		gl.uniform2f(
			uniforms.projection,
			(projection * height) / width,
			projection,
		);
		gl.uniform2f(uniforms.shift, yaw * 0.13, pitch * 0.055);
		gl.uniform3f(uniforms.side, 1, 0, yaw * 0.014);
		gl.uniform3f(uniforms.up, 0, 1, pitch * 0.014);
		gl.uniform3f(uniforms.forward, -yaw * 0.014, -pitch * 0.014, 1);
		gl.uniform2f(uniforms.pointer, x * ratio, y * ratio);
		gl.uniform2f(uniforms.viewport, pixelWidth, pixelHeight);
		gl.clear(gl.DEPTH_BUFFER_BIT | gl.COLOR_BUFFER_BIT);
		gl.drawElements(gl.TRIANGLE_STRIP, strip.length, gl.UNSIGNED_SHORT, 0);
		root.dataset.firstFrame = "ready";
	}

	const controller = new AbortController();
	const { signal } = controller;
	let screenTexture;
	let screenTimer = 0;
	let screenIndex = 0;
	const queueDraw = () => {
		if (frame) return;
		frame = requestAnimationFrame(() => {
			frame = 0;
			redraw();
		});
	};
	const observer = new MutationObserver(() => {
		if (
			!root.isConnected ||
			["ready", "still", "fallback"].includes(root.dataset.render)
		) {
			dispose();
		} else if (screenTexture) {
			syncScreens();
		}
	});
	function syncScreens() {
		const { classList } = document.documentElement;
		const covered =
			classList.contains("intro-on") && !classList.contains("intro-releasing");
		if (document.hidden || covered || !screenTexture) {
			clearInterval(screenTimer);
			screenTimer = 0;
			return;
		}
		if (screenTimer) return;
		const advance = () => {
			screenIndex = (screenIndex + 1) % 6;
			gl.uniform1f(uniforms.screenFrame, screenIndex);
			queueDraw();
		};
		advance();
		screenTimer = setInterval(advance, 440);
	}

	function installScreens(screen) {
		if (!screen) return;
		const { atlas, x, y, width, height } = screen;
		if (!signal.aborted) {
			screenTexture = createTexture(gl, gl.TEXTURE2, gl.LINEAR);
			gl.texImage2D(
				gl.TEXTURE_2D,
				0,
				gl.RGBA,
				gl.RGBA,
				gl.UNSIGNED_BYTE,
				atlas,
			);
			gl.uniform1i(uniforms.screens, 2);
			gl.uniform4f(uniforms.screenArea, x, y, width, height);
			observer.observe(document.documentElement, {
				attributes: true,
				attributeFilter: ["class"],
			});
			document.addEventListener("visibilitychange", syncScreens, { signal });
			syncScreens();
		}
		atlas.close();
	}

	function dispose() {
		clearInterval(screenTimer);
		cancelAnimationFrame(frame);
		observer.disconnect();
		controller.abort();
		delete root.dataset.firstFrame;
		document.documentElement.classList.remove("room-depth-start");
		gl.deleteBuffer(elements);
		gl.deleteProgram(program);
		gl.deleteTexture(imageTexture);
		gl.deleteTexture(depthTexture);
		if (screenTexture) gl.deleteTexture(screenTexture);
		canvas.remove();
	}

	root.addEventListener(
		"pointermove",
		(event) => {
			const bounds = root.getBoundingClientRect();
			pointers.x = event.clientX - bounds.left;
			pointers.y = bounds.bottom - event.clientY;
			if (!reduced) {
				pointers.yaw = (2 * pointers.x) / bounds.width - 1;
				pointers.pitch = (2 * pointers.y) / bounds.height - 1;
			}
			queueDraw();
		},
		{ passive: true, signal },
	);
	root.addEventListener(
		"pointerleave",
		() => {
			pointers.x = pointers.y = -10000;
			pointers.yaw = pointers.pitch = 0;
			queueDraw();
		},
		{ passive: true, signal },
	);
	canvas.addEventListener("webglcontextlost", dispose, { once: true, signal });
	addEventListener("resize", queueDraw, { passive: true, signal });
	observer.observe(root, {
		attributes: true,
		attributeFilter: ["data-render"],
	});
	if (root.parentNode) observer.observe(root.parentNode, { childList: true });
	redraw();
	void decodedScreens.then(installScreens).catch(() => {});
}

const root = document.querySelector("quine-room");
const canvas = root?.querySelector("[data-room-first-canvas]");
const seed = window.roomFirstFrame;
delete window.roomFirstFrame;
if (root && canvas && seed) {
	void showFirstFrame(root, canvas, seed)
		.catch(() => {})
		.finally(() => {
			if (!root.dataset.firstFrame)
				document.documentElement.classList.remove("room-depth-start");
		});
}
