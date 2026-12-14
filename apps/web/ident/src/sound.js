// The ident's original sound, synthesised from oscillators and filtered noise in an
// OfflineAudioContext: no samples, no borrowed motif. Design-spec section 9.4.
//
// 1. A low mechanical register and a fine tick as the axis switches on.
// 2. Seven soft tonal latches, one per arriving rail, panned to where it came from.
// 3. A harmonic rise while the rails register: partials of D enter one by one.
// 4. A short warm sub detent at the lock, then a restrained D chord under the wordmark.

import * as T from "./timeline.js";

const PEAK_DBFS = -3;

/** Pitch and pan of each plate's latch, by stack position (0 = bottom). D major pentatonic. */
const LATCH = [
  { freq: 587.33, pan: 0.1 },
  { freq: 659.26, pan: -0.6 },
  { freq: 739.99, pan: -0.35 },
  { freq: 880.0, pan: 0.6 },
  { freq: 987.77, pan: 0.4 },
  { freq: 1174.66, pan: -0.55 },
  { freq: 1318.51, pan: 0.05 },
];

const D2 = 73.416;
const CHORD = [
  { freq: 146.83, gain: 0.07, pan: -0.15 },
  { freq: 220.0, gain: 0.058, pan: 0.2 },
  { freq: 293.66, gain: 0.052, pan: -0.3 },
  { freq: 369.99, gain: 0.042, pan: 0.3 },
  { freq: 440.0, gain: 0.036, pan: -0.1 },
  { freq: 659.26, gain: 0.022, pan: 0.25 },
];

function random(seed) {
  let s = seed >>> 0 || 1;
  return () => {
    s ^= s << 13;
    s ^= s >>> 17;
    s ^= s << 5;
    return (s >>> 0) / 4294967296;
  };
}

function impulse(ctx, seconds, rand) {
  const length = Math.round(seconds * ctx.sampleRate);
  const buffer = ctx.createBuffer(2, length, ctx.sampleRate);
  for (let c = 0; c < 2; c++) {
    const data = buffer.getChannelData(c);
    let low = 0;
    for (let i = 0; i < length; i++) {
      const t = i / ctx.sampleRate;
      const env = Math.exp(-t * 3.4) * Math.min(1, t / 0.012);
      // A one-pole low-pass that closes over time: the tail darkens as it decays.
      low += (rand() * 2 - 1 - low) * (0.32 - 0.24 * (t / seconds));
      data[i] = low * env;
    }
  }
  return buffer;
}

export async function renderSound() {
  const sampleRate = T.SAMPLE_RATE;
  const length = Math.round(T.DURATION * sampleRate);
  const ctx = new OfflineAudioContext({ numberOfChannels: 2, length, sampleRate });
  const rand = random(0x5eed);

  const master = ctx.createGain();
  const glue = ctx.createDynamicsCompressor();
  glue.threshold.value = -20;
  glue.knee.value = 12;
  glue.ratio.value = 2.5;
  glue.attack.value = 0.006;
  glue.release.value = 0.25;
  master.connect(glue).connect(ctx.destination);
  master.gain.setValueAtTime(1, T.DURATION - 0.32);
  master.gain.linearRampToValueAtTime(0, T.DURATION - 0.01);

  const reverb = ctx.createConvolver();
  reverb.buffer = impulse(ctx, 2.0, rand);
  const reverbReturn = ctx.createGain();
  reverbReturn.gain.value = 0.5;
  reverb.connect(reverbReturn).connect(master);

  const noise = ctx.createBuffer(1, sampleRate, sampleRate);
  const noiseData = noise.getChannelData(0);
  for (let i = 0; i < noiseData.length; i++) noiseData[i] = rand() * 2 - 1;

  /** A voice bus: gain into a panner, dry to the master and a send to the reverb. */
  function bus(pan = 0, send = 0.2) {
    const input = ctx.createGain();
    const panner = ctx.createStereoPanner();
    panner.pan.value = pan;
    input.connect(panner).connect(master);
    const sendGain = ctx.createGain();
    sendGain.gain.value = send;
    panner.connect(sendGain).connect(reverb);
    return input;
  }

  /** A struck tone: fast attack, exponential decay with time constant `tau`. */
  function tone(dest, freq, start, { attack = 0.003, tau = 0.1, gain = 0.1, type = "sine", sweepTo = 0, sweep = 0 }) {
    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, start);
    if (sweepTo) osc.frequency.exponentialRampToValueAtTime(sweepTo, start + sweep);
    const env = ctx.createGain();
    env.gain.setValueAtTime(0, start);
    env.gain.linearRampToValueAtTime(gain, start + attack);
    env.gain.setTargetAtTime(0, start + attack, tau);
    osc.connect(env).connect(dest);
    osc.start(start);
    osc.stop(Math.min(T.DURATION, start + attack + tau * 9));
  }

  /** A filtered-noise transient: the mechanical part of a click or a latch. */
  function click(dest, start, { freq = 3000, q = 4, gain = 0.1, tau = 0.004 }) {
    const src = ctx.createBufferSource();
    src.buffer = noise;
    const band = ctx.createBiquadFilter();
    band.type = "bandpass";
    band.frequency.value = freq;
    band.Q.value = q;
    const env = ctx.createGain();
    env.gain.setValueAtTime(gain, start);
    env.gain.setTargetAtTime(0, start, tau);
    src.connect(band).connect(env).connect(dest);
    src.start(start, rand() * 0.5, tau * 12);
  }

  // 1. Signal: low register, mechanical body and a fine tick.
  const signal = bus(0, 0.25);
  tone(signal, D2, T.SIGNAL, { attack: 0.03, tau: 0.45, gain: 0.2 });
  tone(signal, D2 * 2, T.SIGNAL, { attack: 0.02, tau: 0.25, gain: 0.05 });
  click(signal, T.SIGNAL, { freq: 210, q: 1.3, gain: 0.55, tau: 0.018 });
  click(signal, T.SIGNAL, { freq: 3400, q: 5, gain: 0.22, tau: 0.003 });
  tone(signal, 2349.32, T.SIGNAL, { attack: 0.001, tau: 0.03, gain: 0.035 });

  // A quiet D bed that carries the low register into the rise.
  const bed = ctx.createOscillator();
  bed.frequency.value = D2;
  const bedGain = ctx.createGain();
  bedGain.gain.setValueAtTime(0, 0);
  bedGain.gain.linearRampToValueAtTime(0.045, 0.7);
  bedGain.gain.setValueAtTime(0.045, T.DETENT);
  bedGain.gain.setTargetAtTime(0, T.DETENT, 0.4);
  bed.connect(bedGain).connect(bus(0, 0.1));
  bed.start(0);
  bed.stop(T.DURATION);

  // 2. Seven latches, one per arrival.
  for (let k = 0; k < T.ARRIVAL_ORDER.length; k++) {
    const plate = T.ARRIVAL_ORDER[k];
    const at = T.arrivalTime(k);
    const { freq, pan } = LATCH[plate];
    const voice = bus(pan, 0.3);
    tone(voice, freq, at, { attack: 0.002, tau: 0.07, gain: 0.065 });
    tone(voice, freq * 2.003, at, { attack: 0.002, tau: 0.035, gain: 0.018 });
    click(voice, at, { freq: freq * 2, q: 6, gain: 0.12, tau: 0.0025 });
  }

  // 3. Harmonic rise: partials of D2 enter one at a time behind an opening filter.
  const riseFilter = ctx.createBiquadFilter();
  riseFilter.type = "lowpass";
  riseFilter.Q.value = 0.5;
  riseFilter.frequency.setValueAtTime(380, T.REGISTER_START);
  riseFilter.frequency.exponentialRampToValueAtTime(3200, T.DETENT);
  const riseGain = ctx.createGain();
  riseGain.gain.setValueAtTime(0.55, T.REGISTER_START);
  riseGain.gain.linearRampToValueAtTime(1, T.DETENT - 0.05);
  riseFilter.connect(riseGain);
  const riseLeft = bus(-0.3, 0.3);
  const riseRight = bus(0.3, 0.3);
  const split = ctx.createGain();
  riseGain.connect(split);
  split.connect(riseLeft);
  split.connect(riseRight);
  for (let n = 1; n <= 12; n++) {
    const enter = T.REGISTER_START + (n - 1) * 0.15;
    const amp = 0.06 / Math.pow(n, 0.8);
    for (const detune of [-2.5, 2.5]) {
      const osc = ctx.createOscillator();
      osc.frequency.value = D2 * n;
      osc.detune.value = detune;
      const env = ctx.createGain();
      env.gain.setValueAtTime(0, enter);
      env.gain.linearRampToValueAtTime(amp, enter + 0.5);
      env.gain.setValueAtTime(amp, T.DETENT);
      env.gain.setTargetAtTime(0, T.DETENT, n <= 2 ? 0.5 : 0.05);
      osc.connect(env).connect(riseFilter);
      osc.start(enter);
      osc.stop(T.DURATION);
    }
  }

  // 4a. Detent: a short warm sub and one mechanical click.
  const detent = bus(0, 0.12);
  tone(detent, 92, T.DETENT, { attack: 0.003, tau: 0.16, gain: 0.4, sweepTo: 46, sweep: 0.07 });
  tone(detent, 140, T.DETENT, { attack: 0.002, tau: 0.05, gain: 0.06, type: "triangle", sweepTo: 110, sweep: 0.05 });
  click(detent, T.DETENT, { freq: 1800, q: 1.8, gain: 0.32, tau: 0.006 });
  click(detent, T.DETENT, { freq: 4800, q: 3, gain: 0.12, tau: 0.003 });

  // 4b. Resolve under the wordmark: a restrained D chord with a soft root below it.
  CHORD.forEach(({ freq, gain, pan }, i) => {
    const voice = bus(pan, 0.45);
    const start = T.WORDMARK + i * 0.02;
    for (const [mult, level] of [
      [1, 1],
      [2, 0.12],
    ]) {
      const osc = ctx.createOscillator();
      osc.frequency.value = freq * mult;
      const env = ctx.createGain();
      env.gain.setValueAtTime(0, start);
      env.gain.linearRampToValueAtTime(gain * level, start + 0.35);
      env.gain.setTargetAtTime(0, start + 0.5, 0.95);
      osc.connect(env).connect(voice);
      osc.start(start);
      osc.stop(T.DURATION);
    }
  });
  tone(bus(0, 0.2), D2, T.WORDMARK, { attack: 0.25, tau: 0.8, gain: 0.08 });

  const buffer = await ctx.startRendering();

  let peak = 0;
  for (let c = 0; c < buffer.numberOfChannels; c++) {
    const data = buffer.getChannelData(c);
    for (let i = 0; i < data.length; i++) peak = Math.max(peak, Math.abs(data[i]));
  }
  const scale = peak > 0 ? Math.pow(10, PEAK_DBFS / 20) / peak : 1;
  for (let c = 0; c < buffer.numberOfChannels; c++) {
    const data = buffer.getChannelData(c);
    for (let i = 0; i < data.length; i++) data[i] *= scale;
  }

  const sections = [
    ["signal", 0, 0.8],
    ["seven paths", 0.8, 2.6],
    ["registration", 2.6, 4.8],
    ["precision lock", 4.8, 6.2],
    ["brand resolve", 6.2, T.DURATION],
  ].map(([name, from, to]) => {
    let p = 0;
    let sum = 0;
    let count = 0;
    for (let c = 0; c < 2; c++) {
      const data = buffer.getChannelData(c);
      for (let i = Math.round(from * sampleRate); i < Math.min(data.length, Math.round(to * sampleRate)); i++) {
        p = Math.max(p, Math.abs(data[i]));
        sum += data[i] * data[i];
        count++;
      }
    }
    const db = (v) => Math.round(20 * Math.log10(Math.max(v, 1e-9)) * 10) / 10;
    return { name, peakDbfs: db(p), rmsDbfs: db(Math.sqrt(sum / count)) };
  });

  return { buffer, report: { peakDbfs: PEAK_DBFS, sections } };
}
