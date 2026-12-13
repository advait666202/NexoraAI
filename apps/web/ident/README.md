# Launch ident generator

Source for the Nexora launch introduction (design-spec section 9): a 7.8-second film with original sound. Everything in it is made here: a three.js scene and synthesised sound, encoded by the browser's own WebCodecs. No footage, samples, stock audio or new dependencies. The app plays the result from `public/ident/`, through `components/ident/launch-ident.tsx`.

## What it produces

| File | What it is |
|---|---|
| `public/ident/nexora-ident.mp4` | The film: H.264 High 4.0 at 1920 × 1080 and 30 fps (234 frames), AAC-LC at 160 kbps, 48 kHz stereo. About 2.3 MB, with `moov` first so playback starts while it downloads. |
| `public/ident/nexora-ident-poster.jpg` | The final frame. It is the poster for reduced motion and the fallback when the video cannot play. |
| `public/ident/nexora-ident.en.vtt` | Sound captions. Written by hand, not rendered: update them if the timeline changes. |
| `ident/master/nexora-ident-master.wav` | The sound master: 48 kHz, 24-bit, peak −3 dBFS. |

## The film

"Seven signals. One clear decision."

| Time (s) | Picture | Sound |
|---|---|---|
| 0.0–0.8 | Obsidian stage; one fine cyan line, the common axis, switches on | A low mechanical tone and one fine tick |
| 0.8–2.6 | Seven machined rails arrive from seven directions, each with a small edge signal | Seven soft tonal latches, panned to where each rail came from |
| 2.6–4.8 | The rails register on the axis, bottom first; a cyan trace climbs through them | Partials of D enter one at a time: a harmonic rise |
| 4.8–6.2 | One mechanical detent; the top rail's edge turns from cyan to lavender | A short, warm sub-bass detent |
| 6.2–7.8 | NEXORA AI resolves in off-white and holds | A restrained D chord that decays |

- **Materials:** smoked graphite, matte ceramic, satin titanium and dark anodised metal, lit by a room environment, one key light and a violet rim light.
- **Neon:** only the axis and the rail edges emit, and only they bloom. The wordmark is composited after tone mapping, so it never glows.
- **Wordmark:** set in Geist, the product typeface, which ships inside the `next` package under the SIL Open Font License 1.1. There is no approved logo yet, so the film uses the wordmark only.
- **Colours:** the dark theme's tokens: canvas `#080b12`, cyan `#55e4f2` and lavender `#b9a2ff`. The violet field is `#5b3fc4`.

All timing lives in `src/timeline.js`, so a change there moves the picture and the sound together.

## Rendering

From `apps/web`:

```sh
node ident/render.mjs                       # render everything (about 45 s on a laptop GPU)
node ident/render.mjs --stills 1.5,4.4,7.7 --out <folder>   # PNG frames for review
node ident/render.mjs --verify              # play the MP4 back and compare its last frame with the poster
node ident/render.mjs --preview             # a browser window that plays it live, with sound
```

The runner opens `src/index.html` in headless Chromium on an https origin (WebCodecs needs a secure context) and serves files from disk. It needs:

- **playwright-core.** It is not a dependency of the app. If Node cannot resolve it, set `PLAYWRIGHT_CORE` to the folder of an installed copy.
- **A Chromium with H.264 and AAC encoders.** Pass `--channel chrome` or `--channel msedge`, or set `CHROMIUM_PATH`. A GPU is used when one is available.

### How the encode stays faithful

- **Frames are a pure function of time.** Each frame averages six sub-frames inside a 180° shutter, each with sub-pixel jitter. This gives motion blur and anti-aliasing, and on one machine the same code renders the same picture.
- **The page converts colour itself.** It turns each frame into I420 with BT.709 limited range and dither, and the MP4 says so in a `colr` box. The browser's own RGB conversion is not used. `--verify` checks the result: the played last frame differs from the poster by about 1 level on average.
- **Audio priming is measured, not assumed.** The page decodes the AAC it produced, finds the encoder's priming delay by correlation, and writes it into the audio edit list. With Chromium 1255 on Windows it measured 0.
- **The MP4 writer is small and local.** It lives in `src/mp4.js`: no reordered frames, fast start, half-second interleave. The encoder must not produce B-frames; the page stops with an error if it does.

## Playback rules in the app (9.5)

- **First load only.** The film plays on the first load of the home page, muted. Moving between pages does not replay it, nor does opening the app on another page.
- **Nothing is stored.** No browser storage is used, so a full reload of the home page plays it again. Keeping "seen" needs an approved mechanism first.
- **Reduced motion.** With reduced motion, or motion paused, the launch shows the poster, the description and a Play button.
- **Replay.** **Replay introduction** in the footer and in Controls starts the film from 0. Sound stays on if it was turned on earlier in the tab.
- **Controls.** Skip (or Escape), a Sound toggle and a Captions toggle are always there. The film closes itself when it ends, and focus returns to where it was.
