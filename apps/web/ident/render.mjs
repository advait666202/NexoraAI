// Renders the Nexora launch ident in headless Chromium (WebGL + WebCodecs) and writes:
//   public/ident/nexora-ident.mp4         H.264 + AAC, 1920x1080, 30 fps, 7.8 s, fast start
//   public/ident/nexora-ident-poster.jpg  the final frame: poster and static fallback
//   ident/master/nexora-ident-master.wav  the sound master, 48 kHz, 24-bit
//
// Usage (from apps/web):
//   node ident/render.mjs                          render everything
//   node ident/render.mjs --stills 0.5,2,4.6,7.7 --out <folder>   PNG frames for review
//   node ident/render.mjs --verify                 play the MP4 back in the browser and report
//   node ident/render.mjs --preview                open a browser window that plays it live, with sound
//
// Needs playwright-core (set PLAYWRIGHT_CORE to its folder if Node cannot resolve it) and a
// Chromium with H.264 and AAC encoders: pass --channel chrome or --channel msedge, or set
// CHROMIUM_PATH. It is a build tool for the asset, not a dependency of the app.

import { createRequire } from "node:module";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const web = path.resolve(here, "..");
const require = createRequire(import.meta.url);
const ORIGIN = "https://ident.local";

function option(name) {
  const index = process.argv.indexOf(`--${name}`);
  if (index === -1) return undefined;
  const value = process.argv[index + 1];
  return value && !value.startsWith("--") ? value : true;
}

function loadPlaywright() {
  for (const candidate of [process.env.PLAYWRIGHT_CORE, "playwright-core", "playwright"].filter(Boolean)) {
    try {
      return require(candidate);
    } catch {
      // try the next one
    }
  }
  throw new Error("playwright-core was not found. Set PLAYWRIGHT_CORE to the folder of an installed copy.");
}

const TYPES = {
  ".html": "text/html",
  ".js": "text/javascript",
  ".woff2": "font/woff2",
  ".mp4": "video/mp4",
  ".jpg": "image/jpeg",
  ".vtt": "text/vtt",
};

const ROUTES = [
  ["/src/", path.join(here, "src")],
  ["/vendor/three/", path.join(web, "node_modules", "three")],
  ["/public/", path.join(web, "public")],
];

function fileFor(pathname) {
  if (pathname === "/") return path.join(here, "src", "index.html");
  if (pathname === "/fonts/geist-latin.woff2") {
    return path.join(web, "node_modules", "next", "dist", "next-devtools", "server", "font", "geist-latin.woff2");
  }
  for (const [prefix, base] of ROUTES) {
    if (pathname.startsWith(prefix)) {
      const file = path.resolve(base, decodeURIComponent(pathname.slice(prefix.length)));
      return file.startsWith(base + path.sep) ? file : null;
    }
  }
  return null;
}

async function openPage() {
  const { chromium } = loadPlaywright();
  const channel = option("channel");
  const launch = { headless: !option("preview"), args: ["--autoplay-policy=no-user-gesture-required"] };
  if (typeof channel === "string") launch.channel = channel;
  else if (process.env.CHROMIUM_PATH) launch.executablePath = process.env.CHROMIUM_PATH;
  const browser = await chromium.launch(launch);
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  page.on("console", (message) => {
    if (message.type() === "error" || message.type() === "warning") console.log(`[page ${message.type()}] ${message.text()}`);
  });
  page.on("pageerror", (error) => console.log(`[page error] ${error.message}`));
  // WebCodecs needs a secure context: serve the generator on an https origin from disk.
  await page.route(`${ORIGIN}/**`, async (route) => {
    const file = fileFor(new URL(route.request().url()).pathname);
    if (!file) return route.fulfill({ status: 404, body: "Not found" });
    try {
      const body = await readFile(file);
      await route.fulfill({ status: 200, body, contentType: TYPES[path.extname(file)] ?? "application/octet-stream" });
    } catch {
      await route.fulfill({ status: 404, body: "Not found" });
    }
  });
  return { browser, page };
}

async function renderAll(page) {
  const outputs = { ".wav": path.join(here, "master"), default: path.join(web, "public", "ident") };
  await mkdir(outputs[".wav"], { recursive: true });
  await mkdir(outputs.default, { recursive: true });
  await page.exposeFunction("identSave", async (name, base64) => {
    const folder = outputs[path.extname(name)] ?? outputs.default;
    const file = path.join(folder, path.basename(name));
    await writeFile(file, Buffer.from(base64, "base64"));
    console.log(`wrote ${path.relative(web, file)}`);
  });
  await page.goto(`${ORIGIN}/`);
  const bitrate = Number(option("bitrate") ?? 3_000_000);
  const started = Date.now();
  const report = await page.evaluate((b) => window.identRender({ bitrate: b }), bitrate);
  console.log(JSON.stringify({ ...report, seconds: (Date.now() - started) / 1000 }, null, 2));
}

async function renderStills(page) {
  const out = path.resolve(String(option("out") ?? path.join(here, "stills")));
  await mkdir(out, { recursive: true });
  await page.goto(`${ORIGIN}/`);
  const subframes = Number(option("subframes") ?? 6);
  for (const t of String(option("stills")).split(",").map(Number)) {
    const base64 = await page.evaluate(([time, s]) => window.identStill(time, s), [t, subframes]);
    const file = path.join(out, `still-${t.toFixed(2)}.png`);
    await writeFile(file, Buffer.from(base64, "base64"));
    console.log(`wrote ${file}`);
  }
}

async function verify(page) {
  await page.goto(`${ORIGIN}/`);
  const result = await page.evaluate(async () => {
    const video = document.createElement("video");
    video.muted = true;
    video.playsInline = true;
    video.src = "/public/ident/nexora-ident.mp4";
    document.body.append(video);
    await new Promise((resolve, reject) => {
      video.onloadedmetadata = resolve;
      video.onerror = () => reject(new Error(`video error ${video.error?.code}: ${video.error?.message}`));
    });
    const meta = { duration: video.duration, width: video.videoWidth, height: video.videoHeight };
    const sample = (source) => {
      const canvas = new OffscreenCanvas(480, 270);
      const ctx = canvas.getContext("2d", { willReadFrequently: true });
      ctx.drawImage(source, 0, 0, 480, 270);
      return ctx.getImageData(0, 0, 480, 270).data;
    };
    // Sample the last presented frame during playback. (Drawing a paused video after a seek is
    // not reliable in headless Chromium: it can return a stale frame.)
    let last = null;
    const onFrame = (now, frame) => {
      if (frame.mediaTime >= 7.7) last = sample(video);
      if (!video.ended) video.requestVideoFrameCallback(onFrame);
    };
    video.requestVideoFrameCallback(onFrame);
    await video.play();
    await new Promise((resolve) => {
      video.onended = resolve;
    });
    const played = {
      ended: video.ended,
      decodedFrames: video.webkitDecodedFrameCount,
      droppedFrames: video.webkitDroppedFrameCount,
      audioBytes: video.webkitAudioDecodedByteCount,
    };
    if (!last) return { ...meta, ...played, lastFrameVsPoster: "no frame presented after 7.7 s" };
    // Compare the last frame with the poster (rendered straight from the scene).
    const poster = new Image();
    poster.src = "/public/ident/nexora-ident-poster.jpg";
    await poster.decode();
    const a = last;
    const b = sample(poster);
    let total = 0;
    let worst = 0;
    for (let i = 0; i < a.length; i += 4) {
      for (let c = 0; c < 3; c++) {
        const d = Math.abs(a[i + c] - b[i + c]);
        total += d;
        worst = Math.max(worst, d);
      }
    }
    return { ...meta, ...played, lastFrameVsPoster: { meanAbsDiff: total / ((a.length / 4) * 3), worst } };
  });
  console.log(JSON.stringify(result, null, 2));
}

const { browser, page } = await openPage();
try {
  if (option("stills")) await renderStills(page);
  else if (option("verify")) await verify(page);
  else if (option("preview")) {
    await page.goto(`${ORIGIN}/?preview`);
    console.log("Click the picture to play. Close the window to finish.");
    await page.waitForEvent("close", { timeout: 0 });
  }
  else await renderAll(page);
} finally {
  await browser.close();
}
