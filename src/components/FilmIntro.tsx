"use client";

/**
 * Tap-to-open film for the painted templates. Shows the film's first frame with the
 * template's own prompt on top (`children`); a tap plays it and starts the music (the
 * gesture browsers require), and the last frame is the hero painting, so it dissolves
 * into the page. Unlike `Envelope`, nothing plays until the guest taps.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { cldImagePreset, cldVideo } from "@/lib/cloudinary";
import { withBasePath } from "@/lib/basePath";

interface FilmIntroProps {
  onOpen: () => void;
  audioRef: React.RefObject<HTMLAudioElement | null>;
  /** Base name in /public: {name}-m.mp4/.webp (portrait) and {name}-d.mp4/.webp (landscape). */
  name: string;
  label: string;
  introVideo?: string; // wedding.assets.intro_video replaces the painted film
  introBg?: string;    // wedding.assets.intro_bg replaces its first frame
  children: React.ReactNode;
}

export default function FilmIntro({ onOpen, audioRef, name, label, introVideo, introBg, children }: FilmIntroProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const opened = useRef(false);
  const [started, setStarted] = useState(false);
  const [playing, setPlaying] = useState(false);
  const reduceMotion = useReducedMotion();
  const [cut] = useState(() => (typeof window !== "undefined" && window.matchMedia("(min-aspect-ratio: 1/1)").matches ? "d" : "m"));

  const open = useCallback(() => {
    if (opened.current) return;
    opened.current = true;
    onOpen();
  }, [onOpen]);

  const playMusic = () => {
    const audio = audioRef.current;
    if (!audio) return;
    audio.volume = 0.3;
    audio.play().catch(() => {});
  };

  const start = () => {
    if (started) return;
    setStarted(true);
    playMusic();
    const video = videoRef.current;
    if (!video || reduceMotion) return open();
    video.play().catch(open);
  };

  // Slow connection: don't leave the guest staring at a still.
  useEffect(() => {
    if (!started || playing) return;
    const id = setTimeout(open, 5000);
    return () => clearTimeout(id);
  }, [started, playing, open]);

  return (
    <motion.div className="fixed inset-0 z-50 overflow-hidden bg-[var(--intro-bg,#f6e6da)]" exit={{ opacity: 0 }} transition={{ duration: 0.9 }}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={cldImagePreset(introBg, "hero") || withBasePath(`/${name}-${cut}.webp`)} alt="" className="absolute inset-0 h-full w-full object-cover" />
      <video
        ref={videoRef}
        src={cldVideo(introVideo) || withBasePath(`/${name}-${cut}.mp4`)}
        className={`absolute inset-0 h-full w-full object-cover transition-opacity duration-300 ${playing ? "opacity-100" : "opacity-0"}`}
        playsInline muted preload="auto" aria-hidden
        onPlaying={() => setPlaying(true)}
        onEnded={open}
        onError={() => started && open()}
      />
      <button type="button" onClick={start} aria-label={label} className="absolute inset-0 h-full w-full cursor-pointer">
        <span className={`block h-full w-full transition-opacity duration-500 ${started ? "opacity-0" : "opacity-100"}`}>{children}</span>
      </button>
      <button
        type="button"
        onClick={() => { playMusic(); open(); }}
        className="absolute right-4 top-4 rounded-full bg-black/45 px-4 py-2 font-sans text-sm text-white backdrop-blur-sm transition-colors hover:bg-black/60"
      >
        Skip
      </button>
    </motion.div>
  );
}

export function MusicButton({ isMuted, onToggle, className }: { isMuted: boolean; onToggle: () => void; className: string }) {
  return (
    <button type="button" onClick={onToggle} aria-label={isMuted ? "Turn music on" : "Turn music off"} className={className}>
      <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        <path d="M9 18V6l11-2v12" /><circle cx="6.5" cy="18" r="2.5" /><circle cx="17.5" cy="16" r="2.5" />
        {isMuted && <path d="M3 3l18 18" />}
      </svg>
    </button>
  );
}
