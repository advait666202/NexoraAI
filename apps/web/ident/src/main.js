// Entry point of the generator page. render.mjs opens it in Chromium and calls the window
// functions below; open it with ?preview to watch the ident in real time with its sound.

import { createIdent } from "./scene.js";
import { encodeIdent, rgbaBytes } from "./encode.js";
import { renderSound } from "./sound.js";
import * as T from "./timeline.js";

const status = document.getElementById("status");
const say = (text) => {
  status.textContent = text;
};

let identPromise = null;
function getIdent(subframes) {
  identPromise ??= (async () => {
    // Geist, the product typeface (SIL Open Font License 1.1), from the installed next package.
    const face = new FontFace("Geist", "url(/fonts/geist-latin.woff2)", { weight: "100 900" });
    await face.load();
    document.fonts.add(face);
    return createIdent(document.querySelector("canvas"), { subframes });
  })();
  return identPromise;
}

async function blobBase64(blob) {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  let binary = "";
  for (let i = 0; i < bytes.length; i += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  }
  return btoa(binary);
}

/** One frame as a PNG (base64), at time t in seconds. */
window.identStill = async (t, subframes) => {
  const ident = await getIdent();
  ident.render(t, { subframes });
  const rgba = rgbaBytes(ident.read(), ident.width, ident.height, 0);
  const canvas = new OffscreenCanvas(ident.width, ident.height);
  canvas.getContext("2d").putImageData(new ImageData(rgba, ident.width, ident.height), 0, 0);
  return blobBase64(await canvas.convertToBlob({ type: "image/png" }));
};

/** The whole deliverable set. Files go back to Node through window.identSave. */
window.identRender = async (options = {}) => {
  const ident = await getIdent();
  const result = await encodeIdent(ident, { ...options, progress: say });
  for (const [name, blob] of Object.entries(result.files)) {
    await window.identSave(name, await blobBase64(blob));
  }
  say("Done.");
  return result.report;
};

async function preview() {
  const ident = await getIdent(1);
  const { buffer } = await renderSound();
  say("Click the picture to play with sound.");
  document.querySelector("canvas").addEventListener("click", () => {
    const audio = new AudioContext({ sampleRate: T.SAMPLE_RATE });
    const source = audio.createBufferSource();
    source.buffer = buffer;
    source.connect(audio.destination);
    const start = audio.currentTime + 0.1;
    source.start(start);
    const tick = () => {
      const t = audio.currentTime - start;
      ident.render(Math.max(0, Math.min(t, T.DURATION - 1 / T.FPS)), { subframes: 1, toScreen: true });
      if (t < T.DURATION) requestAnimationFrame(tick);
      else audio.close();
    };
    tick();
  });
  ident.render(T.DURATION - 1 / T.FPS, { subframes: 1, toScreen: true });
}

if (new URLSearchParams(location.search).has("preview")) {
  preview().catch((error) => say(`Preview failed: ${error.message}`));
} else {
  say("Ready.");
}
