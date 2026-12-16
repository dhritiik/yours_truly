"use client";

/**
 * TEMPLATE: MorPankh_v1 ("Mor Pankh")
 * Krishna's peacock feather: a fan of plumes sweeps apart onto the moonlit Yamuna, each
 * event opens its own tail fan, the countdown sits in feather eyes, and guests can play a
 * bansuri (flute) at the end. Same WeddingData/Guest contract as the other templates.
 */

import { useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Cormorant_Upright, Crimson_Pro } from "next/font/google";
import type { Guest, WeddingData, WeddingEvent } from "@/lib/types";
import RsvpSection from "@/components/RsvpSection";
import StorySection from "@/components/StorySection";
import DressCodeBlock from "@/components/DressCodeBlock";
import FilmIntro, { MusicButton } from "@/components/FilmIntro";
import { RenderCustomText } from "@/components/RenderCustomText";
import { Wording } from "@/components/Wording";
import { AmbientBackground } from "@/components/TemplateAmbientBackground";
import { useCountdown } from "@/hooks/use-countdown";
import { withBasePath } from "@/lib/basePath";
import { coupleOrder } from "@/lib/coupleOrder";
import { cldImagePreset, cldVideo } from "@/lib/cloudinary";
import { getAmbient, getEventDate, getEventEmblem, getGuestEventSeats, getMainEvent, getVisibleEvents } from "@/lib/templateEvents";
import s from "./MorPankh_v1.module.css";

const display = Cormorant_Upright({ weight: "600", subsets: ["latin"], variable: "--tpl-display", display: "swap" });
const body = Crimson_Pro({ style: ["normal", "italic"], subsets: ["latin"], variable: "--font-body", display: "swap" });

const art = (name: string) => withBasePath(`/mor-pankh-${name}.webp`);
const DEFAULT_HERO = "/mor-pankh-hero-m.webp";
const DRIFT = [[12, 17, 0], [34, 22, -9], [58, 19, -4], [79, 24, -14], [92, 18, -11]]; // left %, seconds, delay
const PLUMES = 13;
// Finger holes on the painted flute (left %), tuned to raga Bhupali.
const HOLES: [string, number, number][] = [["Sa", 43.2, 523.3], ["Re", 51, 587.3], ["Ga", 58.7, 659.3], ["Pa", 66.4, 784], ["Dha", 74.2, 880], ["high Sa", 81.9, 1046.5]];
const TUNE = [2, 3, 4, 5, 4, 3, 2, 3, 2, 1, 0]; // indexes into HOLES

interface TemplateProps {
  wedding: WeddingData;
  guest?: Guest | null;
  skipEnvelope?: boolean;
}

function PlumeEvent({ event, seats }: { event: WeddingEvent; seats?: number }) {
  const [open, setOpen] = useState(false);
  const [venue, ...address] = (event.location_details ?? "").split(",");
  const group = event.event_group?.trim();
  return (
    <motion.article data-panel data-adj="event-card" data-item={event.event_id} className={`${s.event} ${open ? s.open : ""}`} onViewportEnter={() => setOpen(true)} viewport={{ once: true, amount: 0.3 }}>
      <div data-adj="event-art" className={s.fan}>
        {Array.from({ length: PLUMES }, (_, i) => (
          // eslint-disable-next-line @next/next/no-img-element
          <img key={i} src={art("feather")} alt="" className={s.plume} style={{ "--i": i - (PLUMES - 1) / 2 } as React.CSSProperties} />
        ))}
        <div className={s.disc}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={event.image_url ? cldImagePreset(event.image_url, "card") : withBasePath(`/invite-emblem-${getEventEmblem(event, "lotus")}.webp`)}
            alt="" loading="lazy" decoding="async" className={event.image_url ? s.cover : undefined}
          />
        </div>
      </div>
      {group && group.toLowerCase() !== event.event_name.trim().toLowerCase() && <p data-adj="event-group" className={s.group}>{group}</p>}
      <h3 data-adj="event-name" className={`${s.display} ${s.eventName}`}>{event.event_name}</h3>
      <p data-adj="event-when" className={s.when}>{event.date_display}{event.date_display && event.time_display && ", "}<span className="whitespace-pre">{event.time_display}</span></p>
      {event.description && <p data-adj="event-description" className="whitespace-pre-line">{event.description}</p>}
      {event.location_details && <p data-adj="event-venue" className={s.venue}><strong>{venue}</strong>{address.join(",").trim()}</p>}
      {event.parking_note && <p className="italic" data-adj="event-parking">{event.parking_note}</p>}
      <DressCodeBlock dressCode={event.dress_code} variant="peacock" />
      {typeof seats === "number" && <p data-adj="event-seats" className={s.seats}>{seats} {seats === 1 ? "seat" : "seats"} reserved for you</p>}
      {event.maps_url && <a data-adj="event-map" className={s.button} href={event.maps_url} target="_blank" rel="noopener noreferrer"><Wording k="event-map">Open in Maps</Wording></a>}
    </motion.article>
  );
}

function Countdown({ event, createdAt }: { event: WeddingEvent; createdAt: string }) {
  const date = useMemo(() => getEventDate(event, createdAt), [event, createdAt]);
  const left = useCountdown(date);
  if (!left) return null;
  return (
    <div className={s.count} role="timer">
      <h2 data-adj="countdown-heading" className={`${s.display} ${s.heading}`}><Wording k="countdown-heading">Counting down</Wording></h2>
      <p data-adj="countdown-event" data-item={event.event_id}>to {event.event_name}, {event.date_display}</p>
      <div data-adj="countdown" className={s.eyes}>
        {Object.entries(left).map(([unit, n], i) => (
          <div key={unit} className={s.eye} style={{ "--i": i } as React.CSSProperties}>
            <b>{n}</b>
            <span>{n === 1 ? unit.slice(0, -1) : unit}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

/** One breath of flute: two soft tones with vibrato, plus filtered noise for the air. */
function playNote(ctx: AudioContext, freq: number, at: number, length: number) {
  const out = ctx.createGain();
  out.gain.setValueAtTime(0.0001, at);
  out.gain.exponentialRampToValueAtTime(0.22, at + 0.07);
  out.gain.setValueAtTime(0.2, at + length * 0.6);
  out.gain.exponentialRampToValueAtTime(0.0001, at + length);
  out.connect(ctx.destination);
  const vibrato = ctx.createOscillator();
  const depth = ctx.createGain();
  vibrato.frequency.value = 5.2;
  depth.gain.value = freq * 0.006;
  vibrato.connect(depth);
  const nodes: AudioScheduledSourceNode[] = [vibrato];
  for (const [type, multiple, level] of [["sine", 1, 0.8], ["triangle", 2, 0.07]] as const) {
    const tone = ctx.createOscillator();
    const gain = ctx.createGain();
    tone.type = type;
    tone.frequency.value = freq * multiple;
    gain.gain.value = level;
    depth.connect(tone.frequency);
    tone.connect(gain).connect(out);
    nodes.push(tone);
  }
  const air = ctx.createBufferSource();
  const buffer = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * length), ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  air.buffer = buffer;
  const band = ctx.createBiquadFilter();
  band.type = "bandpass";
  band.frequency.value = freq * 2;
  const airGain = ctx.createGain();
  airGain.gain.value = 0.05;
  air.connect(band).connect(airGain).connect(out);
  nodes.push(air);
  for (const node of nodes) { node.start(at); node.stop(at + length + 0.05); }
}

function Bansuri() {
  const audio = useRef<AudioContext | null>(null);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const [plumes, setPlumes] = useState<{ id: number; hole: number }[]>([]);
  const [playing, setPlaying] = useState(false);
  const nextId = useRef(0);

  useEffect(() => () => {
    timers.current.forEach(clearTimeout);
    void audio.current?.close();
  }, []);

  const sound = (hole: number, delay = 0, length = 1.1) => {
    const ctx = (audio.current ??= new AudioContext());
    void ctx.resume();
    playNote(ctx, HOLES[hole][2], ctx.currentTime + delay + 0.02, length);
    timers.current.push(setTimeout(() => setPlumes((p) => [...p.slice(-11), { id: nextId.current++, hole }]), delay * 1000));
  };
  const tune = () => {
    setPlaying(true);
    TUNE.forEach((hole, i) => sound(hole, i * 0.46, i === TUNE.length - 1 ? 1.8 : 0.72));
    timers.current.push(setTimeout(() => setPlaying(false), TUNE.length * 460 + 1400));
  };
  return (
    <div className={s.bansuri}>
      <div data-adj="flute" className={s.flute}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={art("flute")} alt="" width={1000} height={108} loading="lazy" />
        {HOLES.map(([name, left], i) => (
          <button key={name} type="button" className={s.hole} style={{ left: `${left}%` }} onClick={() => sound(i)} aria-label={`Play ${name}`} />
        ))}
        {plumes.map(({ id, hole }) => (
          // eslint-disable-next-line @next/next/no-img-element
          <img key={id} src={art("feather")} alt="" className={s.note} style={{ left: `${HOLES[hole][1]}%`, "--x": `${((id * 37) % 90) - 45}px` } as React.CSSProperties}
            onAnimationEnd={() => setPlumes((p) => p.filter((n) => n.id !== id))} />
        ))}
      </div>
      <p>Touch the holes to play the flute</p>
      <button type="button" data-adj="footer-button" className={s.button} onClick={tune} disabled={playing}>{playing ? "Playing for them" : <Wording k="footer-button">Play a tune for them</Wording>}</button>
    </div>
  );
}

export default function MorPankhTemplate({ wedding, guest, skipEnvelope = false }: TemplateProps) {
  const [showIntro, setShowIntro] = useState(!skipEnvelope);
  const [isMuted, setIsMuted] = useState(false);
  const audioRef = useRef<HTMLAudioElement>(null);
  const ambient = useMemo(() => getAmbient(wedding), [wedding]);
  const events = useMemo(() => getVisibleEvents(wedding.events, guest), [wedding.events, guest]);
  const main = getMainEvent(events);

  const { signoff_names } = wedding.couple;
  const { first, second, families } = coupleOrder(wedding.couple);
  const logo = cldImagePreset(wedding.assets.logo_image, "logo") || art("crest");
  const photo = wedding.assets.hero_image && !wedding.assets.hero_image.endsWith(DEFAULT_HERO) ? cldImagePreset(wedding.assets.hero_image, "hero") : "";
  const vars = {
    "--hero-m": `url(${photo || art("hero-m")})`, "--hero-d": `url(${photo || art("hero-d")})`,
    "--tile": `url(${art("tile")})`, "--eye": `url(${art("eye")})`, "--night-m": `url(${art("night-m")})`, "--night-d": `url(${art("night-d")})`,
    "--len": Math.max(first.name.length, second.name.length, 5), "--both": first.name.length + second.name.length + 3, // long names set smaller
  } as React.CSSProperties;
  const rise = (delay: number) => ({ initial: { opacity: 0, y: 14 }, animate: showIntro ? {} : { opacity: 1, y: 0 }, transition: { duration: 1.1, delay } });

  return (
    <div className={`${display.variable} ${body.variable}`} style={vars}>
      {wedding.assets.audio_url && <audio ref={audioRef} src={cldVideo(wedding.assets.audio_url)} loop muted={isMuted} />}
      <AnimatePresence>
        {showIntro && (
          <FilmIntro key="intro" name="mor-pankh-intro" label={`Open the invitation from ${first.name} and ${second.name}`} audioRef={audioRef}
            introVideo={wedding.assets.intro_video} introBg={wedding.assets.intro_bg} onOpen={() => setShowIntro(false)}>
            <span className={s.prompt}>
              <span className={s.medal}>
                <span>{guest?.name ? `${guest.name}, you are invited by` : "You are invited by"}</span>
                <span className={s.medalNames}>{first.name} &amp; {second.name}</span>
                <span className={s.tap}>Tap to open the plumes</span>
              </span>
            </span>
          </FilmIntro>
        )}
      </AnimatePresence>

      <div className={s.root} inert={showIntro}>
        {!showIntro && wedding.assets.audio_url && <MusicButton isMuted={isMuted} onToggle={() => setIsMuted(!isMuted)} className={s.fab} />}
        <div className={s.scroller}>
          <section className={`${s.hero} ${photo ? s.photo : ""}`}>
            <div className={s.heroArt} aria-hidden />
            {!showIntro && DRIFT.map(([left, secs, delay]) => (
              // eslint-disable-next-line @next/next/no-img-element
              <img key={left} src={art("blossom")} alt="" className={s.drift} style={{ left: `${left}%`, animationDuration: `${secs}s`, animationDelay: `${delay}s` }} />
            ))}
            <div className={s.heroText}>
              <motion.p {...rise(0.3)} data-adj="hero-intro"><Wording k="hero-intro">Together with their families</Wording></motion.p>
              <motion.h1 data-adj="hero-names" className={`${s.display} ${s.heroNames}`} {...rise(0.7)}>
                <span>{first.name}</span> <span>&amp; {second.name}</span>
              </motion.h1>
              {main?.date_display && <motion.p data-adj="hero-date" data-item={main.event_id} {...rise(1.1)}>{main.date_display}</motion.p>}
            </div>
            <motion.div className={s.heroFoot} {...rise(1.5)}>
              {guest?.name && <p data-adj="hero-guest" className={s.heroGuest}><span data-adj="hero-guest-line" className="inline-block"><Wording k="hero-guest-line">An invitation for</Wording></span> <strong>{guest.name}</strong></p>}
              <a href="#invitation" className={s.scrollCue} aria-label="Read the invitation">
                <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M5 9l7 7 7-7" /></svg>
              </a>
            </motion.div>
          </section>

          <section id="invitation" className={s.invite}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img data-adj="invite-art" src={art("spray")} alt="" width={900} height={507} className={s.spray} />
            <div className={s.column}>
              {wedding.religious_header && (
                <p data-adj="religious-header" className={`font-bold leading-relaxed mb-6 whitespace-pre-line ${wedding.religious_header_style?.color || "text-gold"} ${wedding.religious_header_style?.fontSize || "text-2xl"}`}>{wedding.religious_header}</p>
              )}
              <RenderCustomText adj="blessing-intro" data={wedding.theme_texts?.blessing_intro} defaultColor="" defaultText="With the divine grace & blessings of," />
              {!!families.length && <p data-adj="families" className={s.families}>{families.map((f, i) => <span key={i} data-adj={f.adj} className="block">{f.name}</span>)}</p>}
              <RenderCustomText adj="main-invite" data={wedding.theme_texts?.main_invite} defaultColor="" defaultText="we warmly seek your gracious presence and blessings as we celebrate the union of two hearts and families." />
              <p data-adj="guest-line" className={s.guestLine}>
                <span data-adj="invite-line" className="block"><Wording k="invite-line">We cordially invite</Wording></span>
                <strong data-adj="guest-name">{guest?.name || "You"}</strong>
                <span data-adj="occasion-line" className="block"><Wording k="occasion-line">to grace the {wedding.occasion_label || "wedding ceremony"} of</Wording></span>
              </p>
              <div className={s.couple}>
                <h2 data-adj={`${first.side}-name`} className={`${s.display} ${s.names}`}>{first.name.trim()}</h2>
                {first.parents && <small data-adj={`${first.side}-parents`}>{first.childOf} {first.parents}</small>}
                <i data-adj="ampersand" className={s.display}>&amp;</i>
                <h2 data-adj={`${second.side}-name`} className={`${s.display} ${s.names}`}>{second.name.trim()}</h2>
                {second.parents && <small data-adj={`${second.side}-parents`}>{second.childOf} {second.parents}</small>}
              </div>
              {guest?.custom_note?.trim() && <p className={s.note}>{guest.custom_note.trim()}</p>}
              <RenderCustomText adj="closing-message" data={wedding.theme_texts?.closing_message} defaultColor="" defaultText="As they embark on their journey of love and togetherness, your presence will make their special day even more memorable." />
              {!!signoff_names?.length && (
                <p data-adj="signoff" className={s.signoff}><span data-adj="signoff-heading" className="block"><Wording k="signoff-heading">With best compliments</Wording></span> {signoff_names.map((n, i) => <strong key={i}>{n}</strong>)}</p>
              )}
            </div>

          </section>

          <div className={s.story}><StorySection wedding={wedding} variant="peacock" /></div>

          <section id="events" className={s.events}>
            <AmbientBackground transparent currentTheme={ambient.theme} customParticleUrl={cldImagePreset(ambient.particleUrl, "particle") || undefined} />
            <div className={s.eventsInner}>
              <h2 data-adj="events-heading" className={`${s.display} ${s.heading}`}><Wording k="events-heading">The celebrations</Wording></h2>
              {events.length === 0 && <p className="mt-8 text-center">Event details will be shared soon.</p>}
              <div className={s.list}>
                {events.map((event) => (
                  <PlumeEvent key={event.event_id} event={event} seats={wedding.show_seat_counts !== false ? getGuestEventSeats(event, guest) : undefined} />
                ))}
              </div>
              {main && <Countdown event={main} createdAt={wedding.created_at} />}
            </div>
          </section>

          <RsvpSection wedding={wedding} guest={guest} variant="peacock" />
          <footer className={s.farewell}>
            <div className={s.night} aria-hidden />
            <div>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={logo} alt="" loading="lazy" data-adj="footer-logo" className={s.crest} />
              <p data-adj="footer-blessing"><Wording k="footer-blessing">Your blessings are the only gift we desire</Wording></p>
              <h2 data-adj="footer-names" className={`${s.display} ${s.farewellNames}`}>{first.name} &amp; {second.name}</h2>
              <Bansuri />
            </div>
          </footer>
        </div>
      </div>
    </div>
  );
}
