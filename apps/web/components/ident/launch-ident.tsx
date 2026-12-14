"use client";

import { usePathname } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { useMotionPaused, useReducedMotion } from "@/lib/motion-pref";
import { closeIntroduction, launchIntroduction, setIntroductionSound, useIdent } from "./ident-store";
import styles from "./launch-ident.module.css";

const VIDEO = "/ident/nexora-ident.mp4";
const POSTER = "/ident/nexora-ident-poster.jpg";
const CAPTIONS = "/ident/nexora-ident.en.vtt";

/** What the film shows and sounds like, for when motion or sound is not available (9.5). */
const DESCRIPTION =
  "Seven signals, one clear decision. Seven machined rails arrive from different directions, " +
  "lock onto one fine line of light, and the NEXORA AI wordmark appears. The sound is a low " +
  "mechanical tone, seven soft clicks, a rising tone and a warm closing chord.";

const LEAVE_MS = 240;

/** Load the captions and fire cue changes without the browser drawing them on the video. */
function listenToCues(track: TextTrack, onCue: (text: string) => void) {
  track.mode = "hidden";
  const handler = () => {
    const active = track.activeCues?.[0];
    onCue(active && "text" in active ? String(active.text) : "");
  };
  track.addEventListener("cuechange", handler);
  return () => track.removeEventListener("cuechange", handler);
}

/** logo: waiting for the click on the logo. starting: trying to autoplay. still: showing the poster, play on request. failed: no video. */
type Phase = "logo" | "starting" | "playing" | "still" | "failed";

/**
 * The launch introduction (design-spec section 9). It opens over the home page once per page
 * load, with sound where the browser allows it, and can always be skipped. With reduced motion it shows the final frame
 * and a Play button instead. Replay introduction (footer and Controls) opens it again from the
 * start.
 */
export function LaunchIdent() {
  const pathname = usePathname();
  const { open, reason, run, sound } = useIdent();
  const reduced = useReducedMotion();
  const paused = useMotionPaused();

  useEffect(() => {
    launchIntroduction(pathname);
  }, [pathname]);

  if (!open) return null;
  // A launch respects reduced motion and the site-wide pause; a replay is the person's request.
  const still = reason === "launch" && (reduced || paused);
  return <IdentDialog key={run} still={still} gate={reason === "launch" && !still} sound={sound} />;
}

function IdentDialog({ still, gate, sound }: { still: boolean; gate: boolean; sound: boolean }) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const logoRef = useRef<HTMLButtonElement>(null);
  const primaryRef = useRef<HTMLButtonElement>(null);
  // Fixed for the life of this player: later changes must not restart playback.
  const [startStill] = useState(still);
  /** A launch opens on the logo: the click that starts the film also lets it play with sound. */
  const [startGate] = useState(gate);
  const [startMuted] = useState(!sound);
  const [phase, setPhase] = useState<Phase>(still ? "still" : gate ? "logo" : "starting");
  const [leaving, setLeaving] = useState(false);
  const [captions, setCaptions] = useState(false);
  const [cue, setCue] = useState("");
  /** The browser refused sound before any click or key press, so the film started muted. */
  const [blocked, setBlocked] = useState(false);

  // Open as a modal over the page; on the way out, close it and put focus back where it was.
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    const previous = document.activeElement;
    if (!dialog.open) dialog.showModal();
    (logoRef.current ?? primaryRef.current)?.focus();
    return () => {
      if (dialog.open) dialog.close();
      if (previous instanceof HTMLElement && previous.isConnected) previous.focus({ preventScroll: true });
    };
  }, []);

  // Autoplay with sound unless the person turned it off. If the browser refuses, retry
  // muted; if it still refuses, fall back to the poster and a Play button.
  useEffect(() => {
    const video = videoRef.current;
    if (!video || startStill || startGate) return;
    let cancelled = false;
    const settle = (next: Phase) => {
      if (!cancelled) setPhase((current) => (current === "failed" ? current : next));
    };
    video.muted = startMuted;
    video.currentTime = 0;
    video.play().then(
      () => settle("playing"),
      () => {
        if (cancelled) return;
        if (!video.muted) {
          video.muted = true;
          setIntroductionSound(false);
          setBlocked(true);
          video.play().then(
            () => settle("playing"),
            () => settle("still"),
          );
        } else {
          settle("still");
        }
      },
    );
    return () => {
      cancelled = true;
      video.pause();
    };
  }, [startStill, startGate, startMuted]);

  // Browsers allow sound only after a click or key press: the first one turns it on. Buttons
  // keep their own job (Sound, Skip), and Tab and Escape are left alone.
  useEffect(() => {
    if (!blocked) return;
    const enable = (event: Event) => {
      if (event.target instanceof Element && event.target.closest("button")) return;
      if (event instanceof KeyboardEvent && (event.key === "Tab" || event.key === "Escape")) return;
      setBlocked(false);
      setIntroductionSound(true);
      if (videoRef.current) videoRef.current.muted = false;
    };
    window.addEventListener("pointerdown", enable);
    window.addEventListener("keydown", enable);
    return () => {
      window.removeEventListener("pointerdown", enable);
      window.removeEventListener("keydown", enable);
    };
  }, [blocked]);

  // Captions are drawn by the page (larger than the video's own cues on a phone).
  useEffect(() => {
    const track = videoRef.current?.textTracks[0];
    if (!track) return;
    return listenToCues(track, setCue);
  }, []);

  const finish = useCallback(() => {
    if (leaving) return;
    setLeaving(true);
    videoRef.current?.pause();
    const instant = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    window.setTimeout(closeIntroduction, instant ? 0 : LEAVE_MS);
  }, [leaving]);

  const toggleSound = () => {
    const next = !sound;
    setBlocked(false);
    setIntroductionSound(next);
    if (videoRef.current) videoRef.current.muted = !next;
  };

  const play = () => {
    const video = videoRef.current;
    if (!video) return;
    video.muted = !sound;
    video.currentTime = 0;
    video.play().then(
      () => {
        setPhase("playing");
        primaryRef.current?.focus();
      },
      () => setPhase("failed"),
    );
  };

  const showingPoster = phase === "still" || phase === "failed";

  return (
    <dialog
      ref={dialogRef}
      className={styles.dialog}
      aria-labelledby="ident-title"
      aria-describedby="ident-description"
      data-phase={phase}
      data-leaving={leaving ? "" : undefined}
      onCancel={(event) => {
        event.preventDefault();
        finish();
      }}
      onClose={closeIntroduction}
    >
      <h2 id="ident-title" className="visually-hidden">
        Nexora AI introduction
      </h2>

      <div className={styles.stage}>
        {phase === "failed" ? (
          // eslint-disable-next-line @next/next/no-img-element -- a static poster in a fixed box
          <img className={styles.media} src={POSTER} alt="" />
        ) : null}
        <video
          ref={videoRef}
          className={styles.media}
          hidden={phase === "failed"}
          src={VIDEO}
          poster={showingPoster ? POSTER : undefined}
          // With reduced motion the film loads only if Play is pressed.
          preload={startStill ? "none" : "auto"}
          muted
          playsInline
          disablePictureInPicture
          onEnded={finish}
          onError={() => setPhase("failed")}
        >
          <track kind="captions" src={CAPTIONS} srcLang="en" label="English" />
        </video>
        {phase === "logo" ? (
          <button type="button" className={styles.logo} ref={logoRef} onClick={play}>
            <span className={styles.mark} aria-hidden="true">
              <span />
              <span />
              <span />
            </span>
            <span className={styles.word}>Nexora AI</span>
            <span className={styles.hint}>Click to start, with sound</span>
          </button>
        ) : null}
      </div>

      <div className={styles.bar}>
        <div className={styles.text}>
          {captions && cue && phase === "playing" ? <p className={styles.caption}>{cue}</p> : null}
          {blocked && phase === "playing" ? (
            <p className={styles.notice}>Click anywhere to turn the sound on.</p>
          ) : null}
          {phase === "failed" ? (
            <p className={styles.notice}>The introduction video could not be played.</p>
          ) : null}
          <p id="ident-description" className={showingPoster ? styles.description : "visually-hidden"}>
            {DESCRIPTION}
          </p>
        </div>

        <div className={styles.controls}>
          {phase !== "failed" ? (
            <>
              <button type="button" className={styles.button} aria-pressed={sound} onClick={toggleSound}>
                <SoundIcon on={sound} />
                Sound
              </button>
              <button
                type="button"
                className={styles.button}
                aria-pressed={captions}
                onClick={() => setCaptions((value) => !value)}
              >
                Captions
              </button>
            </>
          ) : null}
          {phase === "still" ? (
            <button type="button" className={styles.button} onClick={play}>
              Play introduction
            </button>
          ) : null}
          <button ref={primaryRef} type="button" className={`${styles.button} ${styles.primary}`} onClick={finish}>
            {showingPoster ? "Continue" : "Skip introduction"}
          </button>
        </div>
      </div>
    </dialog>
  );
}

function SoundIcon({ on }: { on: boolean }) {
  return (
    <svg viewBox="0 0 16 16" aria-hidden="true" className={styles.icon}>
      <path d="M2.5 6h2.2L8 3.2v9.6L4.7 10H2.5z" fill="currentColor" />
      {on ? (
        <path
          d="M10.4 5.6a3.3 3.3 0 0 1 0 4.8M12.2 3.9a5.7 5.7 0 0 1 0 8.2"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.3"
          strokeLinecap="round"
        />
      ) : (
        <path d="M10.5 6l3.5 4m0-4l-3.5 4" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" />
      )}
    </svg>
  );
}
