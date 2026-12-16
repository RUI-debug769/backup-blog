import {
	Group,
	Mesh,
	MeshBasicMaterial,
	PlaneGeometry,
	ShaderMaterial,
	type Texture,
	Vector4,
} from "three";
import { batchRoomProp } from "./room-batching";
import { box, palette } from "./room-geometry";
import {
	characterWindow,
	type roomWorkflow,
	screenSize,
} from "./room-workflow";

function screenMaterial(
	map: Texture,
	workflow: ReturnType<typeof roomWorkflow>,
	editor: boolean,
) {
	if (!editor) return new MeshBasicMaterial({ map, toneMapped: false });
	const view = characterWindow;
	return new ShaderMaterial({
		toneMapped: false,
		uniforms: {
			interfaceMap: { value: workflow.editor },
			modelMap: { value: workflow.character },
			windowRect: {
				value: new Vector4(
					view.x / screenSize.width,
					1 - (view.y + view.height) / screenSize.height,
					view.width / screenSize.width,
					view.height / screenSize.height,
				),
			},
		},
		vertexShader: `
			varying vec2 panelUV;
			void main() {
				panelUV = uv;
				gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
			}
		`,
		fragmentShader: `
			uniform sampler2D interfaceMap;
			uniform sampler2D modelMap;
			uniform vec4 windowRect;
			varying vec2 panelUV;
			void main() {
				vec4 ui = texture2D(interfaceMap, panelUV);
				vec2 viewportUV = clamp((panelUV - windowRect.xy) / windowRect.zw, 0.0, 1.0);
				vec3 character = texture2D(modelMap, viewportUV).rgb;
				gl_FragColor = vec4(mix(character, ui.rgb, ui.a), 1.0);
				#include <colorspace_fragment>
			}
		`,
	});
}

const displays = [
	{
		x: -0.84,
		y: 2.04,
		z: -0.25,
		width: 1.86,
		yaw: 0.035,
		pitch: 0,
		kind: "editor",
	},
	{
		x: 0.96,
		y: 2.05,
		z: -0.18,
		width: 1.53,
		yaw: -0.16,
		pitch: 0,
		kind: "terminal",
	},
	{
		x: -0.83,
		y: 3.06,
		z: -0.36,
		width: 1.4,
		yaw: 0.035,
		pitch: 0.13,
		kind: "jobs",
	},
	{
		x: 0.86,
		y: 2.97,
		z: -0.32,
		width: 1.35,
		yaw: -0.14,
		pitch: 0.12,
		kind: "telemetry",
	},
] as const;

const screenWidth = 0.598;
const screenHeight = 0.336;
const screenCenter = 0.313;

function displaySupport(desk: Group, x: number, height: number) {
	box(
		desk,
		[x, 1.494, -0.62],
		[0.28, 0.048, 0.24],
		0x232a31,
		palette.structure,
	);
	box(
		desk,
		[x, 1.47 + height / 2, -0.67],
		[0.062, height, 0.068],
		0x2b3338,
		palette.structure,
	);
}

export function workstationPanels(
	desk: Group,
	workflow: ReturnType<typeof roomWorkflow>,
): { panel: Group; placeholder: ReturnType<typeof box>; scale: number }[] {
	displaySupport(desk, -0.84, 1.6);
	displaySupport(desk, 0.9, 1.52);
	return displays.map((layout) => {
		const mount = new Group();
		mount.position.set(layout.x, layout.y, layout.z);
		mount.rotation.set(layout.pitch, layout.yaw, 0, "YXZ");
		const panel = new Group();
		mount.add(panel);
		desk.add(mount);
		const reach = layout.z + 0.67;
		box(
			desk,
			[layout.x, layout.y - 0.015, layout.z - reach / 2],
			[0.084, 0.056, reach],
			0x232b30,
			palette.structure,
		);

		const scale = layout.width / screenWidth;
		const mat = screenMaterial(
			workflow[layout.kind],
			workflow,
			layout.kind === "editor",
		);
		const panelHeight = screenHeight * scale;
		const pixels = new Mesh(new PlaneGeometry(layout.width, panelHeight), mat);
		pixels.position.z = 0.017 * scale;
		panel.add(pixels);

		const placeholder = box(
			panel,
			[0, 0, -0.012 * scale],
			[0.62 * scale, 0.37 * scale, 0.045 * scale],
			0x242c34,
			palette.outline,
			0.56,
			0.024,
		);
		return { panel, placeholder, scale };
	});
}

export function finishWorkstationPanels(
	source: Group,
	panels: ReturnType<typeof workstationPanels>,
): void {
	// The original stands are replaced by the desk-mounted VESA supports.
	for (const part of [...source.children]) {
		if (/^MON_(?:DisplayGlass|Base|Foot|Neck|TiltHinge)/.test(part.name))
			part.visible = false;
	}
	batchRoomProp(source);
	for (const [i, { panel, placeholder, scale }] of panels.entries()) {
		const frame = i ? source.clone() : source;
		frame.scale.setScalar(scale);
		frame.position.y = -screenCenter * scale;
		panel.add(frame);
		placeholder.visible = false;
	}
}
