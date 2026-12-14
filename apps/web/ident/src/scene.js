// The Nexora launch ident, as a three.js scene. Every frame is a pure function of time, so a
// render is repeatable: same code, same pixels. Design-spec section 9.1 to 9.3.
//
// Picture: seven machined plates arrive from seven directions, register on one fine axis, lock
// with a single detent, and the NEXORA AI wordmark resolves below them. Neon is emissive only on
// the axis (the signal path) and on plate edges; the wordmark is composited after tone mapping,
// so it never glows.

import * as THREE from "three";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import { FullScreenQuad } from "three/addons/postprocessing/Pass.js";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import * as T from "./timeline.js";

/** Brand colours, from the dark theme tokens in app/globals.css. */
const OBSIDIAN = "#080b12"; // --canvas (dark)
const CYAN = "#55e4f2"; // --neon-cyan (dark)
const LAVENDER = "#b9a2ff"; // --select-edge (dark)
const LAVENDER_EMIT = "#9f86ff"; // a touch deeper, so it still reads lavender after tone mapping
const VIOLET = "#5b3fc4"; // --neon-violet (light): the atmospheric field
const INK = "#eef1f6"; // off-white wordmark

const PLATES = 7;
const PLATE = { length: 5.0, depth: 1.0, radius: 0.045, thickness: 0.06, bevel: 0.011, aperture: 0.095 };
const GAP = 0.2; // final distance between plate centres
const LOOSE_GAP = 0.42; // spacing on arrival, before registration
const AXIS_HALF = 0.98;

/** Where each plate waits between arriving and registering (stack index 0 = bottom). */
const LOOSE = [
  { x: -0.42, z: 0.2, yaw: 5, roll: 1.5, pitch: -2 },
  { x: 0.3, z: -0.25, yaw: -4, roll: -1, pitch: 1.5 },
  { x: -0.2, z: 0.3, yaw: 3, roll: 2, pitch: -1 },
  { x: 0.46, z: -0.1, yaw: -6, roll: -1.5, pitch: 2 },
  { x: -0.32, z: 0.22, yaw: 4, roll: 1, pitch: -1.5 },
  { x: 0.24, z: -0.3, yaw: -3, roll: -2, pitch: 1 },
  { x: -0.14, z: 0.12, yaw: 2, roll: 1, pitch: -1 },
];

/** Seven distinct entry directions, and the attitude each plate starts in. */
const ENTRY = [
  { dir: [0.15, -1, 0.1], yaw: 18, roll: -24, pitch: 12 },
  { dir: [-1, -0.15, -0.3], yaw: -32, roll: 10, pitch: -8 },
  { dir: [-0.5, 0.3, -1], yaw: 26, roll: 16, pitch: 14 },
  { dir: [1, 0.05, -0.2], yaw: 30, roll: -12, pitch: 6 },
  { dir: [0.6, -0.2, -1], yaw: -22, roll: -18, pitch: -12 },
  { dir: [-0.9, 0.5, 0.15], yaw: 34, roll: 20, pitch: -10 },
  { dir: [0.1, 1, -0.25], yaw: -16, roll: 14, pitch: 18 },
];
const ENTRY_DISTANCE = 8;

/** Smoked graphite, matte ceramic, satin titanium, dark anodised metal (section 9.3). */
const MATERIALS = {
  graphite: { color: "#15171c", metalness: 0.25, roughness: 0.5, clearcoat: 0.4, clearcoatRoughness: 0.35 },
  ceramic: { color: "#2e3036", metalness: 0, roughness: 0.8 },
  titanium: { color: "#6f727b", metalness: 1, roughness: 0.5 },
  anodised: { color: "#1d1b28", metalness: 1, roughness: 0.44 },
};
const PLATE_FINISH = ["anodised", "graphite", "ceramic", "graphite", "anodised", "ceramic", "titanium"];

function roundedRect(path, w, h, r) {
  const x = -w / 2;
  const y = -h / 2;
  path.moveTo(x + r, y);
  path.lineTo(x + w - r, y);
  path.absarc(x + w - r, y + r, r, -Math.PI / 2, 0, false);
  path.lineTo(x + w, y + h - r);
  path.absarc(x + w - r, y + h - r, r, 0, Math.PI / 2, false);
  path.lineTo(x + r, y + h);
  path.absarc(x + r, y + h - r, r, Math.PI / 2, Math.PI, false);
  path.lineTo(x, y + r);
  path.absarc(x + r, y + r, r, Math.PI, Math.PI * 1.5, false);
  return path;
}

function plateGeometry() {
  const { length, depth, radius, thickness, bevel, aperture } = PLATE;
  const shape = roundedRect(new THREE.Shape(), length, depth, radius);
  const hole = new THREE.Path();
  hole.absarc(0, 0, aperture, 0, Math.PI * 2, true);
  shape.holes.push(hole);

  const geometry = new THREE.ExtrudeGeometry(shape, {
    depth: thickness - 2 * bevel,
    bevelEnabled: true,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 4,
    curveSegments: 28,
  });
  geometry.rotateX(-Math.PI / 2);
  geometry.center();
  return geometry;
}

const FULLSCREEN_VERTEX = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;

/** A thin emissive line whose light can sweep outward from its centre. */
function signalMaterial(halfLength, axis) {
  return new THREE.ShaderMaterial({
    uniforms: {
      uColor: { value: new THREE.Color(CYAN) },
      uHalf: { value: halfLength },
      uHead: { value: 0 },
      uPulse: { value: 0 },
      uTrail: { value: 0 },
      uBase: { value: 0 },
      uWidth: { value: 0.14 },
      uGain: { value: 1 },
    },
    vertexShader: /* glsl */ `
      uniform float uHalf;
      varying float vS;
      void main() {
        vS = ${axis === "y" ? "position.y" : "position.x"} / uHalf;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor;
      uniform float uHead, uPulse, uTrail, uBase, uWidth, uGain;
      varying float vS;
      void main() {
        ${
          axis === "y"
            ? "float d = (vS + 1.0) * 0.5; // the axis lights from the bottom up"
            : "float d = abs(vS); // an edge lights from its centre outwards"
        }
        float front = exp(-pow((d - uHead) / uWidth, 2.0)) * uPulse * step(0.0001, uHead);
        float behind = (1.0 - smoothstep(uHead - 0.02, uHead + 0.02, d)) * uTrail;
        float level = uBase + behind + front;
        gl_FragColor = vec4(uColor * level * uGain, 1.0);
      }`,
    // Additive: a line at zero gain disappears instead of drawing black.
    blending: THREE.AdditiveBlending,
    transparent: true,
    depthWrite: false,
  });
}

/** The atmospheric violet field behind the structure. */
function fieldMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: { uColor: { value: new THREE.Color(VIOLET) }, uIntensity: { value: 0 } },
    vertexShader: FULLSCREEN_VERTEX,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor;
      uniform float uIntensity;
      varying vec2 vUv;
      void main() {
        vec2 p = (vUv - vec2(0.5, 0.5)) * vec2(1.6, 1.0);
        float glow = exp(-dot(p, p) * 7.0);
        gl_FragColor = vec4(uColor * glow * uIntensity, 1.0);
      }`,
    depthWrite: false,
  });
}

/** Low-discrepancy sub-pixel jitter for the accumulated samples. */
function halton(index, base) {
  let result = 0;
  let f = 1 / base;
  let i = index;
  while (i > 0) {
    result += f * (i % base);
    i = Math.floor(i / base);
    f /= base;
  }
  return result;
}

function detentCurve(t) {
  const x = t - T.DETENT;
  if (x < 0) return 0;
  if (x < 0.035) return T.smooth(x / 0.035);
  const y = x - 0.035;
  return Math.exp(-y / 0.06) * Math.cos((2 * Math.PI * y) / 0.24);
}

/** Light on a plate edge at time t: an arrival sweep, then the trace sweep, then the lock. */
function edgeState(plate, t) {
  const arrive = T.arrivalTime(T.arrivalSlot(plate));
  const pass = T.tracePass(plate);
  const top = plate === PLATES - 1;
  const state = { head: 0, pulse: 0, trail: 0, base: 0, lavender: 0, gain: 2.0 };
  if (t < arrive) return state;

  if (t < pass) {
    state.head = T.expoOut(T.span(t, arrive, arrive + 0.45)) * 1.25;
    state.pulse = 2.2 * (1 - T.span(t, arrive + 0.12, arrive + 0.6));
    state.trail = T.lerp(0.9, 0.12, T.smooth(T.span(t, arrive + 0.1, arrive + 0.85)));
    return state;
  }

  state.base = 0.12;
  state.head = T.expoOut(T.span(t, pass, pass + 0.4)) * 1.25;
  state.pulse = 2.2 * (1 - T.span(t, pass + 0.15, pass + 0.55));
  state.trail = top ? 1 : T.lerp(1, 0.2, T.smooth(T.span(t, pass + 0.15, pass + 0.9)));
  if (top) {
    state.lavender = T.smoother(T.span(t, T.SHIFT_START, T.SHIFT_END));
    state.base = T.lerp(0.12, 0, state.lavender);
    // A brief lift on the detent, then the rim settles to a crisp, steady line.
    state.gain = 2.0 + 0.6 * Math.max(0, detentCurve(t)) - 0.4 * state.lavender;
  } else {
    state.gain = 2.0 * T.lerp(1, 0.12, T.smooth(T.span(t, T.SHIFT_START, T.SHIFT_END + 0.3)));
  }
  return state;
}

/** The axis: switches on at the start, carries the climbing trace, then quietens. */
function axisState(t) {
  if (t < T.TRACE_START - 0.1) {
    // It grows out from its centre, bright for a moment, then waits at a low level.
    const scale = T.expoOut(T.span(t, T.SIGNAL, T.SIGNAL + 0.55));
    const level = T.lerp(0.9, 0.3, T.smooth(T.span(t, T.SIGNAL + 0.25, 1.2)));
    return { climbing: false, scale, base: level, head: 0, pulse: 0, trail: 0, gain: 2.0 };
  }
  const climb = T.span(t, T.TRACE_START - 0.1, T.TRACE_END + 0.05);
  const head = T.smoother(climb) * 1.02;
  const pulse = climb < 1 ? 0.9 : 0.9 * (1 - T.span(t, T.TRACE_END + 0.05, T.TRACE_END + 0.3));
  const quiet = T.smooth(T.span(t, T.SHIFT_START + 0.1, T.SHIFT_END + 0.6));
  const gain = 1.6 * T.lerp(1, 0, quiet) + 0.4 * Math.max(0, detentCurve(t));
  return { climbing: true, scale: 1, base: 0.3, head, pulse, trail: 0.55, gain };
}

export async function createIdent(canvas, options = {}) {
  const width = options.width ?? T.WIDTH;
  const height = options.height ?? T.HEIGHT;
  const defaultSubframes = options.subframes ?? 6;

  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: false,
    alpha: false,
    preserveDrawingBuffer: true,
    powerPreference: "high-performance",
  });
  renderer.setPixelRatio(1);
  renderer.setSize(width, height, false);
  renderer.toneMapping = THREE.NoToneMapping;
  renderer.outputColorSpace = THREE.LinearSRGBColorSpace;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x000000);
  scene.fog = new THREE.Fog(0x000000, 13, 24);
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  pmrem.dispose();

  const camera = new THREE.PerspectiveCamera(24, width / height, 0.1, 100);

  const key = new THREE.DirectionalLight("#dfe6f5", 0);
  key.position.set(-4, 7, 6);
  const rim = new THREE.DirectionalLight("#8f7cff", 0);
  rim.position.set(3, 2.5, -7);
  const traceLight = new THREE.PointLight(CYAN, 0, 2.2, 2);
  const lockLight = new THREE.PointLight(LAVENDER, 0, 2.6, 2);
  scene.add(key, rim, traceLight, lockLight);

  const field = new THREE.Mesh(new THREE.PlaneGeometry(17, 9.5), fieldMaterial());
  field.renderOrder = -1;
  scene.add(field);

  const structure = new THREE.Group();
  scene.add(structure);

  const axisMaterial = signalMaterial(AXIS_HALF, "y");
  const axis = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.004, AXIS_HALF * 2, 12, 1, true), axisMaterial);
  structure.add(axis);

  const plates = [];
  const edgeHalf = PLATE.length / 2 - PLATE.radius;
  for (let p = 0; p < PLATES; p++) {
    const reveal = { value: 0 };
    const finish = MATERIALS[PLATE_FINISH[p]];
    const material = new THREE.MeshPhysicalMaterial({ ...finish, envMapIntensity: 1 });
    material.onBeforeCompile = (shader) => {
      shader.uniforms.uReveal = reveal;
      shader.fragmentShader =
        "uniform float uReveal;\n" +
        shader.fragmentShader.replace("#include <fog_fragment>", "gl_FragColor.rgb *= uReveal;\n#include <fog_fragment>");
    };
    const mesh = new THREE.Mesh(plateGeometry(), material);
    const edgeMaterial = signalMaterial(edgeHalf, "x");
    // On the outer wall of the front face, just proud of it, so it never fights the bevel.
    const edgeSize = p === PLATES - 1 ? 0.0085 : 0.006; // the final rim is a little heavier
    const edge = new THREE.Mesh(new THREE.BoxGeometry(edgeHalf * 2, edgeSize, edgeSize), edgeMaterial);
    edge.position.set(0, 0.35 * (PLATE.thickness / 2 - PLATE.bevel), PLATE.depth / 2 + PLATE.bevel + 0.004);
    const group = new THREE.Group();
    group.add(mesh, edge);
    structure.add(group);

    const entry = ENTRY[p];
    const dir = new THREE.Vector3(...entry.dir).normalize();
    plates.push({ group, mesh, edge, edgeMaterial, reveal, dir, entry, loose: LOOSE[p] });
  }

  // Post: scene (HDR) + bloom on the emissive lines, accumulated over sub-frames for motion blur
  // and anti-aliasing, then tone-mapped, lifted to obsidian and composited with the wordmark.
  const sceneTarget = new THREE.WebGLRenderTarget(width, height, { type: THREE.HalfFloatType, samples: 4 });
  const composer = new EffectComposer(renderer, sceneTarget);
  composer.renderToScreen = false;
  composer.addPass(new RenderPass(scene, camera));
  composer.addPass(new UnrealBloomPass(new THREE.Vector2(width, height), 0.42, 0.3, 0.9));

  const accumTarget = new THREE.WebGLRenderTarget(width, height, { type: THREE.FloatType });
  const accumQuad = new FullScreenQuad(
    new THREE.ShaderMaterial({
      uniforms: { tSrc: { value: null }, uWeight: { value: 1 } },
      vertexShader: FULLSCREEN_VERTEX,
      fragmentShader: /* glsl */ `
        uniform sampler2D tSrc;
        uniform float uWeight;
        varying vec2 vUv;
        void main() { gl_FragColor = vec4(texture2D(tSrc, vUv).rgb * uWeight, 1.0); }`,
      blending: THREE.CustomBlending,
      blendEquation: THREE.AddEquation,
      blendSrc: THREE.OneFactor,
      blendDst: THREE.OneFactor,
      depthTest: false,
      depthWrite: false,
    }),
  );

  const wordCanvas = new OffscreenCanvas(width, height);
  const wordContext = wordCanvas.getContext("2d");
  const wordTexture = new THREE.CanvasTexture(wordCanvas);
  wordTexture.colorSpace = THREE.NoColorSpace;
  wordTexture.flipY = true;
  const lift = new THREE.Color().setStyle(OBSIDIAN, THREE.SRGBColorSpace);
  const ink = new THREE.Color().setStyle(INK, THREE.SRGBColorSpace);
  const finalQuad = new FullScreenQuad(
    new THREE.ShaderMaterial({
      uniforms: {
        tAccum: { value: accumTarget.texture },
        tWord: { value: wordTexture },
        uWordAlpha: { value: 0 },
        // Colours here are display (sRGB) values, applied after tone mapping.
        uLift: { value: new THREE.Vector3(...lift.convertLinearToSRGB().toArray()) },
        uInk: { value: new THREE.Vector3(...ink.convertLinearToSRGB().toArray()) },
        uExposure: { value: 1 },
      },
      vertexShader: FULLSCREEN_VERTEX,
      fragmentShader: /* glsl */ `
        uniform sampler2D tAccum;
        uniform sampler2D tWord;
        uniform float uWordAlpha;
        uniform vec3 uLift;
        uniform vec3 uInk;
        uniform float uExposure;
        varying vec2 vUv;

        // ACES filmic fit (as in three.js), applied by hand so the wordmark can sit outside it.
        vec3 rrtOdt(vec3 v) {
          vec3 a = v * (v + 0.0245786) - 0.000090537;
          vec3 b = v * (0.983729 * v + 0.4329510) + 0.238081;
          return a / b;
        }
        vec3 aces(vec3 color) {
          const mat3 inputMat = mat3(
            vec3(0.59719, 0.07600, 0.02840), vec3(0.35458, 0.90834, 0.13383), vec3(0.04823, 0.01566, 0.83777));
          const mat3 outputMat = mat3(
            vec3(1.60475, -0.10208, -0.00327), vec3(-0.53108, 1.10813, -0.07276), vec3(-0.07367, -0.00605, 1.07602));
          color *= uExposure / 0.6;
          color = outputMat * rrtOdt(inputMat * color);
          return clamp(color, 0.0, 1.0);
        }
        vec3 toSrgb(vec3 c) {
          return mix(pow(c, vec3(1.0 / 2.4)) * 1.055 - 0.055, c * 12.92, vec3(lessThanEqual(c, vec3(0.0031308))));
        }
        void main() {
          vec3 hdr = texture2D(tAccum, vUv).rgb;
          vec3 display = toSrgb(aces(hdr));
          // Lift black to obsidian with a screen blend, so the stage matches the app canvas.
          display = 1.0 - (1.0 - display) * (1.0 - uLift);
          float word = texture2D(tWord, vUv).a * uWordAlpha;
          display = mix(display, uInk, word);
          gl_FragColor = vec4(display, 1.0);
        }`,
      depthTest: false,
      depthWrite: false,
    }),
  );
  const outputTarget = new THREE.WebGLRenderTarget(width, height, { type: THREE.FloatType });

  const fontFamily = options.fontFamily ?? "Geist";
  let wordKey = "";
  function drawWordmark(t) {
    const p = T.span(t, T.WORDMARK, T.WORDMARK + 1.2);
    const tracking = T.lerp(0.46, 0.34, T.quartOut(p));
    const blur = T.lerp(5, 0, T.smooth(T.span(t, T.WORDMARK, T.WORDMARK + 0.8)));
    const rise = T.lerp(12, 0, T.quartOut(p));
    const size = Math.round(height * 0.074);
    const keyNow = `${tracking.toFixed(4)}|${blur.toFixed(3)}|${rise.toFixed(2)}`;
    if (keyNow === wordKey) return;
    wordKey = keyNow;
    const ctx = wordContext;
    ctx.clearRect(0, 0, width, height);
    ctx.font = `500 ${size}px "${fontFamily}"`;
    ctx.letterSpacing = `${(tracking * size).toFixed(2)}px`;
    ctx.textAlign = "center";
    ctx.textBaseline = "alphabetic";
    ctx.filter = blur > 0.05 ? `blur(${blur.toFixed(2)}px)` : "none";
    ctx.fillStyle = "#ffffff";
    // Letter spacing also follows the last letter: shift by half of it to stay centred.
    ctx.fillText("NEXORA AI", width / 2 + (tracking * size) / 2, height * 0.765 + rise);
    wordTexture.needsUpdate = true;
  }

  const target = new THREE.Vector3();
  const lavenderEmit = new THREE.Color(LAVENDER_EMIT);
  const euler = new THREE.Euler();

  function setState(time) {
    const t = Math.min(T.DURATION, Math.max(0, time));
    const deg = THREE.MathUtils.degToRad;

    // Camera: a slow push and a crane down that makes room for the wordmark.
    const whole = T.smoother(t / T.DURATION);
    const dist = T.lerp(14.6, 13.6, whole);
    const elev = deg(T.lerp(15, 19, whole));
    const azim = deg(T.lerp(26, 20, whole));
    const crane = T.lerp(0.05, -0.62, T.smoother(T.span(t, 4.8, 6.7)));
    target.set(0, crane, 0);
    camera.position.set(
      dist * Math.cos(elev) * Math.sin(azim),
      crane + dist * Math.sin(elev),
      dist * Math.cos(elev) * Math.cos(azim),
    );
    camera.lookAt(target);
    camera.updateMatrixWorld();

    // The violet field always faces the camera, well behind the structure.
    field.position.copy(target).addScaledVector(camera.getWorldDirection(new THREE.Vector3()), 8);
    field.quaternion.copy(camera.quaternion);
    field.material.uniforms.uIntensity.value =
      0.075 * T.smooth(T.span(t, 0, 1.4)) + 0.04 * T.smooth(T.span(t, 3.6, 5.0)) - 0.015 * T.smooth(T.span(t, 5.4, 7));

    // Light comes up as the rails arrive: they emerge from darkness.
    const lightUp = T.smooth(T.span(t, 0.5, 1.7));
    key.intensity = 3.0 * lightUp;
    rim.intensity = 1.6 * T.smooth(T.span(t, 0.7, 2.2));
    scene.environmentIntensity = 0.42 * lightUp;

    const detent = detentCurve(t);
    structure.position.y = -0.022 * Math.max(0, detent);

    for (let p = 0; p < PLATES; p++) {
      const plate = plates[p];
      const arrive = T.arrivalTime(T.arrivalSlot(p));
      const startTravel = arrive - T.ARRIVAL_TRAVEL;
      const travel = T.quartOut(T.span(t, startTravel, arrive));
      plate.group.visible = t >= startTravel;
      plate.reveal.value = T.smooth(T.span(t, startTravel, startTravel + 0.32));

      const regStart = T.REGISTER_START + p * T.REGISTER_STAGGER;
      const reg = T.smoother(T.span(t, regStart, regStart + T.REGISTER_LENGTH));
      const loose = plate.loose;
      const looseY = (p - 3) * LOOSE_GAP;
      const finalY = (p - 3) * GAP * (1 - 0.07 * detent);
      const hover = 0.012 * Math.sin(2 * Math.PI * 0.6 * (t - arrive) + p) * T.smooth(T.span(t, arrive, arrive + 0.4)) * (1 - reg);

      const fromD = (1 - travel) * ENTRY_DISTANCE;
      const x = T.lerp(loose.x, 0, reg) + plate.dir.x * fromD;
      const y = T.lerp(looseY, finalY, reg) + plate.dir.y * fromD + hover;
      const z = T.lerp(loose.z, 0, reg) + plate.dir.z * fromD;
      plate.group.position.set(x, y, z);

      const entry = plate.entry;
      const settle = 1 - travel;
      euler.set(
        deg(T.lerp(loose.pitch, 0, reg) + entry.pitch * settle),
        deg(T.lerp(loose.yaw, 0, reg) + entry.yaw * settle),
        deg(T.lerp(loose.roll, 0, reg) + entry.roll * settle),
      );
      plate.group.rotation.copy(euler);

      const edge = edgeState(p, t);
      const u = plate.edgeMaterial.uniforms;
      u.uHead.value = edge.head;
      u.uPulse.value = edge.pulse;
      u.uTrail.value = edge.trail;
      u.uBase.value = edge.base;
      u.uGain.value = edge.gain * plate.reveal.value;
      u.uColor.value.set(CYAN).lerp(lavenderEmit, edge.lavender);
    }

    const a = axisState(t);
    const au = axisMaterial.uniforms;
    axis.scale.set(1, Math.max(0.0001, a.scale), 1);
    au.uBase.value = a.base;
    au.uHead.value = a.head;
    au.uPulse.value = a.pulse;
    au.uTrail.value = a.trail;
    au.uGain.value = a.gain;

    // A small cyan light rides the trace; a lavender one marks the locked edge.
    const climbY = T.lerp(-AXIS_HALF, AXIS_HALF, Math.min(1, a.head));
    traceLight.position.set(0, climbY + structure.position.y, 0.05);
    traceLight.intensity = a.climbing ? 0.5 * Math.min(1, a.pulse / 1.4) : 0;
    const topEdge = edgeState(PLATES - 1, t);
    lockLight.position.set(0, 3 * GAP + 0.25, PLATE.depth / 2 + 0.45);
    lockLight.intensity = 0.9 * topEdge.lavender;
  }

  function render(time, { subframes = defaultSubframes, toScreen = false } = {}) {
    renderer.setRenderTarget(accumTarget);
    renderer.setClearColor(0x000000, 0);
    renderer.clear(true, false, false);
    const shutter = 0.5 / T.FPS;
    for (let s = 0; s < subframes; s++) {
      const ts = subframes > 1 ? time + ((s + 0.5) / subframes - 0.5) * shutter : time;
      setState(ts);
      if (subframes > 1) {
        camera.setViewOffset(width, height, halton(s + 1, 2) - 0.5, halton(s + 1, 3) - 0.5, width, height);
      } else {
        camera.clearViewOffset();
      }
      composer.render();
      accumQuad.material.uniforms.tSrc.value = composer.readBuffer.texture;
      accumQuad.material.uniforms.uWeight.value = 1 / subframes;
      renderer.setRenderTarget(accumTarget);
      renderer.autoClear = false;
      accumQuad.render(renderer);
      renderer.autoClear = true;
    }
    camera.clearViewOffset();

    const wordAlpha = T.smooth(T.span(time, T.WORDMARK, T.WORDMARK + T.WORDMARK_IN));
    if (wordAlpha > 0) drawWordmark(time);
    finalQuad.material.uniforms.uWordAlpha.value = wordAlpha;
    renderer.setRenderTarget(toScreen ? null : outputTarget);
    finalQuad.render(renderer);
    renderer.setRenderTarget(null);
  }

  /** Display-referred RGBA floats (0 to 1, sRGB), bottom row first. */
  function read(buffer = new Float32Array(width * height * 4)) {
    renderer.readRenderTargetPixels(outputTarget, 0, 0, width, height, buffer);
    return buffer;
  }

  return { width, height, render, read, renderer };
}
