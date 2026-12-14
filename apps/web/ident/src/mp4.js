// A small MP4 (ISO BMFF) writer for one H.264 track and one AAC track. The moov box comes
// before the media data ("fast start"), so playback can begin while the file downloads, and
// audio and video are interleaved in half-second chunks.

const text = new TextEncoder();

function bytes(parts) {
  const flat = [];
  const walk = (part) => {
    if (Array.isArray(part)) part.forEach(walk);
    else flat.push(part);
  };
  walk(parts);
  const size = flat.reduce((total, part) => total + part.length, 0);
  const out = new Uint8Array(size);
  let offset = 0;
  for (const part of flat) {
    out.set(part, offset);
    offset += part.length;
  }
  return out;
}

const u8 = (v) => Uint8Array.of(v & 255);
const u16 = (v) => Uint8Array.of((v >>> 8) & 255, v & 255);
const u24 = (v) => Uint8Array.of((v >>> 16) & 255, (v >>> 8) & 255, v & 255);
const u32 = (v) => Uint8Array.of((v >>> 24) & 255, (v >>> 16) & 255, (v >>> 8) & 255, v & 255);
const fourcc = (s) => text.encode(s);
const zeros = (n) => new Uint8Array(n);

function box(type, ...parts) {
  const body = bytes(parts);
  return bytes([u32(8 + body.length), fourcc(type), body]);
}

function fullBox(type, version, flags, ...parts) {
  return box(type, u8(version), u24(flags), ...parts);
}

const MATRIX = [0x00010000, 0, 0, 0, 0x00010000, 0, 0, 0, 0x40000000].map(u32);
const LANGUAGE_UND = 0x55c4;

/** MPEG-4 descriptor with the four-byte length form. */
function descriptor(tag, ...parts) {
  const body = bytes(parts);
  const n = body.length;
  const length = Uint8Array.of(0x80 | ((n >>> 21) & 0x7f), 0x80 | ((n >>> 14) & 0x7f), 0x80 | ((n >>> 7) & 0x7f), n & 0x7f);
  return bytes([u8(tag), length, body]);
}

function runLength(values) {
  const runs = [];
  for (const value of values) {
    const last = runs[runs.length - 1];
    if (last && last.value === value) last.count++;
    else runs.push({ value, count: 1 });
  }
  return runs;
}

function sampleTables(track, chunkOffsets) {
  const stts = runLength(track.samples.map((s) => s.duration));
  const stsc = [];
  track.chunks.forEach((chunk, index) => {
    const last = stsc[stsc.length - 1];
    if (!last || last.count !== chunk.length) stsc.push({ first: index + 1, count: chunk.length });
  });
  const parts = [
    fullBox("stsd", 0, 0, u32(1), track.sampleEntry),
    fullBox("stts", 0, 0, u32(stts.length), stts.map((r) => [u32(r.count), u32(r.value)])),
  ];
  if (track.kind === "video") {
    const keys = [];
    track.samples.forEach((s, i) => {
      if (s.key) keys.push(i + 1);
    });
    parts.push(fullBox("stss", 0, 0, u32(keys.length), keys.map(u32)));
  }
  parts.push(
    fullBox("stsc", 0, 0, u32(stsc.length), stsc.map((r) => [u32(r.first), u32(r.count), u32(1)])),
    fullBox("stsz", 0, 0, u32(0), u32(track.samples.length), track.samples.map((s) => u32(s.data.length))),
    fullBox("stco", 0, 0, u32(chunkOffsets.length), chunkOffsets.map(u32)),
  );
  return box("stbl", ...parts);
}

function trak(track, id, movieDuration, chunkOffsets) {
  const video = track.kind === "video";
  const mediaDuration = track.samples.reduce((total, s) => total + s.duration, 0);
  const tkhd = fullBox(
    "tkhd",
    0,
    3,
    u32(0),
    u32(0),
    u32(id),
    u32(0),
    u32(movieDuration),
    zeros(8),
    u16(0),
    u16(0),
    u16(video ? 0 : 0x0100),
    u16(0),
    MATRIX,
    u32(video ? track.width * 65536 : 0),
    u32(video ? track.height * 65536 : 0),
  );
  // One edit: play from media time `skip` (the AAC encoder's priming) for the movie duration.
  const edts = box("edts", fullBox("elst", 0, 0, u32(1), u32(movieDuration), u32(track.skip ?? 0), u16(1), u16(0)));
  const mdhd = fullBox("mdhd", 0, 0, u32(0), u32(0), u32(track.timescale), u32(mediaDuration), u16(LANGUAGE_UND), u16(0));
  const hdlr = fullBox(
    "hdlr",
    0,
    0,
    u32(0),
    fourcc(video ? "vide" : "soun"),
    zeros(12),
    text.encode(video ? "VideoHandler" : "SoundHandler"),
    u8(0),
  );
  const header = video ? fullBox("vmhd", 0, 1, zeros(8)) : fullBox("smhd", 0, 0, zeros(4));
  const dinf = box("dinf", fullBox("dref", 0, 0, u32(1), fullBox("url ", 0, 1)));
  const minf = box("minf", header, dinf, sampleTables(track, chunkOffsets));
  return box("trak", tkhd, edts, box("mdia", mdhd, hdlr, minf));
}

function avc1Entry({ width, height, avcC }) {
  const compressor = zeros(32);
  return box(
    "avc1",
    zeros(6),
    u16(1),
    zeros(16),
    u16(width),
    u16(height),
    u32(0x00480000),
    u32(0x00480000),
    u32(0),
    u16(1),
    compressor,
    u16(0x0018),
    u16(0xffff),
    box("avcC", avcC),
    // BT.709 primaries, transfer and matrix, limited range: how the frames were converted.
    box("colr", fourcc("nclx"), u16(1), u16(1), u16(1), u8(0)),
    box("pasp", u32(1), u32(1)),
  );
}

function mp4aEntry({ sampleRate, channels, asc, bitrate }) {
  const esds = fullBox(
    "esds",
    0,
    0,
    descriptor(
      0x03,
      u16(0),
      u8(0),
      descriptor(0x04, u8(0x40), u8(0x15), u24(0), u32(bitrate), u32(bitrate), descriptor(0x05, asc)),
      descriptor(0x06, u8(0x02)),
    ),
  );
  return box(
    "mp4a",
    zeros(6),
    u16(1),
    zeros(8),
    u16(channels),
    u16(16),
    u16(0),
    u16(0),
    u32(sampleRate * 65536),
    esds,
  );
}

/**
 * video: { width, height, fps, avcC, samples: [{ data, key }] }
 * audio: { sampleRate, channels, asc, bitrate, skip, samples: [{ data, duration }] }
 * duration: seconds. Returns the file as a Uint8Array.
 */
export function muxMp4({ video, audio, duration }) {
  const movieTimescale = 1000;
  const movieDuration = Math.round(duration * movieTimescale);
  const videoTimescale = video.fps * 1000;
  const tracks = [
    {
      kind: "video",
      timescale: videoTimescale,
      width: video.width,
      height: video.height,
      sampleEntry: avc1Entry(video),
      samples: video.samples.map((s, i) => ({ ...s, duration: 1000, time: i / video.fps })),
      chunks: [],
    },
    {
      kind: "audio",
      timescale: audio.sampleRate,
      skip: audio.skip,
      sampleEntry: mp4aEntry(audio),
      samples: (() => {
        let at = 0;
        return audio.samples.map((s) => {
          const sample = { ...s, time: (at - audio.skip) / audio.sampleRate };
          at += s.duration;
          return sample;
        });
      })(),
      chunks: [],
    },
  ];

  // Interleave: for each half second, a video chunk and then an audio chunk.
  const order = [];
  const slice = 0.5;
  const slots = Math.ceil(Math.max(...tracks.map((t) => t.samples[t.samples.length - 1].time + 1)) / slice);
  const cursor = tracks.map(() => 0);
  for (let slot = 0; slot < slots + 1; slot++) {
    const until = (slot + 1) * slice;
    tracks.forEach((track, ti) => {
      const chunk = [];
      while (cursor[ti] < track.samples.length && (track.samples[cursor[ti]].time < until || slot === slots)) {
        chunk.push(track.samples[cursor[ti]++]);
      }
      if (chunk.length) {
        track.chunks.push(chunk);
        order.push({ track: ti, chunk });
      }
    });
  }

  const ftyp = box("ftyp", fourcc("isom"), u32(0x200), fourcc("isom"), fourcc("iso2"), fourcc("avc1"), fourcc("mp41"));
  const buildMoov = (offsets) =>
    box(
      "moov",
      fullBox(
        "mvhd",
        0,
        0,
        u32(0),
        u32(0),
        u32(movieTimescale),
        u32(movieDuration),
        u32(0x00010000),
        u16(0x0100),
        zeros(10),
        MATRIX,
        zeros(24),
        u32(tracks.length + 1),
      ),
      ...tracks.map((track, ti) => trak(track, ti + 1, movieDuration, offsets[ti])),
    );

  // Build once with placeholder offsets to learn the size of moov, then for real.
  const placeholder = tracks.map((t) => t.chunks.map(() => 0));
  const moovSize = buildMoov(placeholder).length;
  const offsets = tracks.map(() => []);
  let position = ftyp.length + moovSize + 8;
  for (const { track, chunk } of order) {
    offsets[track].push(position);
    position += chunk.reduce((total, s) => total + s.data.length, 0);
  }
  const moov = buildMoov(offsets);
  if (moov.length !== moovSize) throw new Error("moov size changed between passes");
  const mdatBody = bytes(order.map(({ chunk }) => chunk.map((s) => s.data)));
  return bytes([ftyp, moov, u32(8 + mdatBody.length), fourcc("mdat"), mdatBody]);
}
