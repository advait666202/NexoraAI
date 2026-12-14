// Encoding with the browser's own WebCodecs: H.264 video, AAC audio, an MP4 around them,
// the poster (final frame) and a 24-bit WAV master of the sound. Design-spec section 9.6.

import { muxMp4 } from "./mp4.js";
import { renderSound } from "./sound.js";
import * as T from "./timeline.js";

const VIDEO_CODECS = [
  { codec: "avc1.640028", profile: "High 4.0" },
  { codec: "avc1.4d0028", profile: "Main 4.0" },
  { codec: "avc1.42e028", profile: "Constrained Baseline 4.0" },
];
const AUDIO_BITRATE = 160_000;

function random(seed) {
  let s = (seed * 0x9e3779b1) >>> 0 || 1;
  return () => {
    s ^= s << 13;
    s ^= s >>> 17;
    s ^= s << 5;
    return (s >>> 0) / 4294967296;
  };
}

/** Float display RGBA (bottom row first) to 8-bit RGBA, top row first, with TPDF dither. */
export function rgbaBytes(src, width, height, seed) {
  const rand = random(seed + 1);
  const out = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y++) {
    const s = (height - 1 - y) * width * 4;
    const o = y * width * 4;
    for (let i = 0; i < width * 4; i += 4) {
      for (let c = 0; c < 3; c++) out[o + i + c] = Math.round(src[s + i + c] * 255 + rand() + rand() - 1);
      out[o + i + 3] = 255;
    }
  }
  return out;
}

/** Float display RGBA to I420, BT.709 limited range, 2x2 chroma, with TPDF dither. */
function i420(src, width, height, seed) {
  const rand = random(seed + 1);
  const cw = width >> 1;
  const ch = height >> 1;
  const out = new Uint8Array(width * height + 2 * cw * ch);
  const u0 = width * height;
  const v0 = u0 + cw * ch;
  const clamp = (v) => (v < 0 ? 0 : v > 255 ? 255 : Math.round(v));
  for (let y = 0; y < height; y++) {
    const s = (height - 1 - y) * width * 4;
    let o = y * width;
    for (let x = 0; x < width; x++, o++) {
      const i = s + x * 4;
      const luma = 0.2126 * src[i] + 0.7152 * src[i + 1] + 0.0722 * src[i + 2];
      out[o] = clamp(16 + 219 * luma + rand() + rand() - 1);
    }
  }
  for (let y = 0; y < ch; y++) {
    const r0 = (height - 1 - 2 * y) * width * 4;
    const r1 = (height - 2 - 2 * y) * width * 4;
    for (let x = 0; x < cw; x++) {
      const a = r0 + x * 8;
      const c = r1 + x * 8;
      const r = (src[a] + src[a + 4] + src[c] + src[c + 4]) * 0.25;
      const g = (src[a + 1] + src[a + 5] + src[c + 1] + src[c + 5]) * 0.25;
      const b = (src[a + 2] + src[a + 6] + src[c + 2] + src[c + 6]) * 0.25;
      const k = y * cw + x;
      out[u0 + k] = clamp(128 + 224 * (-0.114572 * r - 0.385428 * g + 0.5 * b) + rand() + rand() - 1);
      out[v0 + k] = clamp(128 + 224 * (0.5 * r - 0.454153 * g - 0.045847 * b) + rand() + rand() - 1);
    }
  }
  return out;
}

const asBytes = (source) =>
  source instanceof ArrayBuffer
    ? new Uint8Array(source.slice(0))
    : new Uint8Array(source.buffer.slice(source.byteOffset, source.byteOffset + source.byteLength));

async function pickVideoConfig(width, height, bitrate) {
  for (const option of VIDEO_CODECS) {
    const config = {
      codec: option.codec,
      width,
      height,
      bitrate,
      bitrateMode: "variable",
      framerate: T.FPS,
      latencyMode: "quality",
      avc: { format: "avc" },
    };
    const { supported } = await VideoEncoder.isConfigSupported(config);
    if (supported) return { config, profile: option.profile };
  }
  throw new Error("This browser has no H.264 encoder (WebCodecs). Use Chrome or Edge.");
}

async function encodeVideo(ident, { bitrate, progress }) {
  const { width, height } = ident;
  const { config, profile } = await pickVideoConfig(width, height, bitrate);
  const samples = [];
  let avcC = null;
  let failure = null;
  const encoder = new VideoEncoder({
    output: (chunk, meta) => {
      if (meta?.decoderConfig?.description) avcC = asBytes(meta.decoderConfig.description);
      const data = new Uint8Array(chunk.byteLength);
      chunk.copyTo(data);
      samples.push({ data, key: chunk.type === "key", timestamp: chunk.timestamp });
    },
    error: (error) => {
      failure = error;
    },
  });
  encoder.configure(config);

  const floats = new Float32Array(width * height * 4);
  let poster = null;
  for (let i = 0; i < T.FRAMES; i++) {
    if (failure) throw failure;
    ident.render(i / T.FPS);
    ident.read(floats);
    const frame = new VideoFrame(i420(floats, width, height, i), {
      format: "I420",
      codedWidth: width,
      codedHeight: height,
      timestamp: Math.round((i * 1e6) / T.FPS),
      duration: Math.round(1e6 / T.FPS),
      colorSpace: { primaries: "bt709", transfer: "bt709", matrix: "bt709", fullRange: false },
    });
    encoder.encode(frame, { keyFrame: i % (T.FPS * 2) === 0 });
    frame.close();
    if (i === T.FRAMES - 1) {
      const canvas = new OffscreenCanvas(width, height);
      canvas.getContext("2d").putImageData(new ImageData(rgbaBytes(floats, width, height, i), width, height), 0, 0);
      poster = await canvas.convertToBlob({ type: "image/jpeg", quality: 0.88 });
    }
    while (encoder.encodeQueueSize > 6) await new Promise((resolve) => setTimeout(resolve, 2));
    if (i % 15 === 0) progress?.(`Picture: frame ${i + 1} of ${T.FRAMES}`);
  }
  await encoder.flush();
  encoder.close();
  if (failure) throw failure;
  if (!avcC) throw new Error("The H.264 encoder returned no avcC description.");
  if (samples.length !== T.FRAMES) throw new Error(`Expected ${T.FRAMES} video samples, got ${samples.length}.`);
  for (let i = 1; i < samples.length; i++) {
    // The writer has no composition offsets: frames must come out in display order.
    if (samples[i].timestamp <= samples[i - 1].timestamp) throw new Error("The encoder reordered frames (B-frames).");
  }
  return { width, height, fps: T.FPS, avcC, samples, codec: config.codec, profile, poster };
}

async function encodeAudio(buffer) {
  const config = { codec: "mp4a.40.2", sampleRate: T.SAMPLE_RATE, numberOfChannels: 2, bitrate: AUDIO_BITRATE };
  const { supported } = await AudioEncoder.isConfigSupported(config);
  if (!supported) throw new Error("This browser has no AAC encoder (WebCodecs). Use Chrome or Edge.");
  const samples = [];
  let asc = null;
  let failure = null;
  const encoder = new AudioEncoder({
    output: (chunk, meta) => {
      if (meta?.decoderConfig?.description) asc = asBytes(meta.decoderConfig.description);
      const data = new Uint8Array(chunk.byteLength);
      chunk.copyTo(data);
      samples.push({ data, duration: Math.round((chunk.duration * T.SAMPLE_RATE) / 1e6) || 1024 });
    },
    error: (error) => {
      failure = error;
    },
  });
  encoder.configure(config);
  const block = 1024 * 8;
  for (let offset = 0; offset < buffer.length; offset += block) {
    const n = Math.min(block, buffer.length - offset);
    const planar = new Float32Array(n * 2);
    planar.set(buffer.getChannelData(0).subarray(offset, offset + n), 0);
    planar.set(buffer.getChannelData(1).subarray(offset, offset + n), n);
    const data = new AudioData({
      format: "f32-planar",
      sampleRate: T.SAMPLE_RATE,
      numberOfFrames: n,
      numberOfChannels: 2,
      timestamp: Math.round((offset * 1e6) / T.SAMPLE_RATE),
      data: planar,
    });
    encoder.encode(data);
    data.close();
  }
  await encoder.flush();
  encoder.close();
  if (failure) throw failure;
  // AAC-LC, 48 kHz, stereo, if the encoder did not describe itself.
  asc ??= Uint8Array.of(0x11, 0x90);
  return { config, asc, samples };
}

/**
 * The AAC encoder adds priming samples at the start. Decode what it produced and find the lag
 * against the source, so an edit list can skip exactly that many samples on playback.
 */
async function measureAudioDelay(audio, source) {
  const decoded = [];
  let failure = null;
  const decoder = new AudioDecoder({
    output: (data) => {
      const plane = new Float32Array(data.numberOfFrames);
      data.copyTo(plane, { planeIndex: 0, format: "f32-planar" });
      decoded.push(plane);
      data.close();
    },
    error: (error) => {
      failure = error;
    },
  });
  decoder.configure({ ...audio.config, description: audio.asc });
  let at = 0;
  for (const sample of audio.samples) {
    decoder.decode(new EncodedAudioChunk({ type: "key", timestamp: Math.round((at * 1e6) / T.SAMPLE_RATE), data: sample.data }));
    at += sample.duration;
  }
  await decoder.flush();
  decoder.close();
  if (failure) throw failure;
  const total = decoded.reduce((n, p) => n + p.length, 0);
  const out = new Float32Array(total);
  let offset = 0;
  for (const plane of decoded) {
    out.set(plane, offset);
    offset += plane.length;
  }
  // Correlate around the first latch, where the signal is sharp.
  const src = source.getChannelData(0);
  const from = Math.round((T.arrivalTime(0) - 0.05) * T.SAMPLE_RATE);
  const to = from + Math.round(0.3 * T.SAMPLE_RATE);
  let best = 0;
  let bestScore = -Infinity;
  for (let lag = -2048; lag <= 4096; lag++) {
    let score = 0;
    for (let i = from; i < to; i++) score += src[i] * out[i + lag];
    if (score > bestScore) {
      bestScore = score;
      best = lag;
    }
  }
  // An edit list can skip samples but cannot delay them: audio ahead of the picture is an error.
  if (best < 0) throw new Error(`Decoded audio runs ${-best} samples ahead of the source.`);
  return best;
}

function wav24(buffer) {
  const channels = buffer.numberOfChannels;
  const frames = buffer.length;
  const dataSize = frames * channels * 3;
  const view = new DataView(new ArrayBuffer(44 + dataSize));
  const ascii = (offset, s) => [...s].forEach((ch, i) => view.setUint8(offset + i, ch.charCodeAt(0)));
  ascii(0, "RIFF");
  view.setUint32(4, 36 + dataSize, true);
  ascii(8, "WAVE");
  ascii(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, channels, true);
  view.setUint32(24, buffer.sampleRate, true);
  view.setUint32(28, buffer.sampleRate * channels * 3, true);
  view.setUint16(32, channels * 3, true);
  view.setUint16(34, 24, true);
  ascii(36, "data");
  view.setUint32(40, dataSize, true);
  const data = [...Array(channels).keys()].map((c) => buffer.getChannelData(c));
  let offset = 44;
  for (let i = 0; i < frames; i++) {
    for (let c = 0; c < channels; c++) {
      const v = Math.round(Math.max(-1, Math.min(1, data[c][i])) * 8388607);
      view.setUint8(offset, v & 255);
      view.setUint8(offset + 1, (v >> 8) & 255);
      view.setUint8(offset + 2, (v >> 16) & 255);
      offset += 3;
    }
  }
  return new Blob([view.buffer], { type: "audio/wav" });
}

export async function encodeIdent(ident, { bitrate = 3_000_000, progress } = {}) {
  progress?.("Sound");
  const sound = await renderSound();
  const audio = await encodeAudio(sound.buffer);
  const skip = await measureAudioDelay(audio, sound.buffer);
  const video = await encodeVideo(ident, { bitrate, progress });
  progress?.("Writing the MP4");
  const mp4 = muxMp4({
    video,
    audio: {
      sampleRate: T.SAMPLE_RATE,
      channels: 2,
      asc: audio.asc,
      bitrate: AUDIO_BITRATE,
      skip,
      samples: audio.samples,
    },
    duration: T.DURATION,
  });
  return {
    files: {
      "nexora-ident.mp4": new Blob([mp4], { type: "video/mp4" }),
      "nexora-ident-poster.jpg": video.poster,
      "nexora-ident-master.wav": wav24(sound.buffer),
    },
    report: {
      video: { codec: video.codec, profile: video.profile, frames: video.samples.length, bitrate },
      audio: { codec: audio.config.codec, frames: audio.samples.length, primingSkipped: skip, bitrate: AUDIO_BITRATE },
      sound: sound.report,
      bytes: mp4.length,
    },
  };
}
