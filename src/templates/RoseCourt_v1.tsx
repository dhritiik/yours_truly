"use client";

/**
 * TEMPLATE: RoseCourt_v1 ("Rose Court")
 * A watercolour Mughal garden in sage and ivory: a curtain of jasmine and roses parts, the
 * names write themselves in, guests brush petals off the date, events bloom along a climbing
 * vine, and petals can be showered at the end. Same WeddingData/Guest contract as the others.
 */

import { useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion, useScroll, useTransform } from "framer-motion";
import { Bellefair, Cormorant_Garamond, Petit_Formal_Script } from "next/font/google";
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
import { getAmbient, getEventDate, getEventEmblem, getGuestEventSeats, getMainEvent, getVisibleEvents, groupEvents } from "@/lib/templateEvents";
import s from "./RoseCourt_v1.module.css";

const display = Bellefair({ weight: "400", subsets: ["latin"], variable: "--tpl-display", display: "swap" });
const script = Petit_Formal_Script({ weight: "400", subsets: ["latin"], variable: "--rc-script", display: "swap" });
const body = Cormorant_Garamond({ style: ["normal", "italic"], subsets: ["latin"], variable: "--font-body", display: "swap" }); // also feeds the font-body class in shared sections

const art = (name: string) => withBasePath(`/rose-court-${name}.webp`);
const DEFAULT_HERO = "/rose-court-hero-m.webp";
const ROSES = ["rose", "rose-blush", "rose-ivory"];
const DRIFT = [[7, 16, 0], [26, 20, -8], [49, 18, -13], [71, 22, -4], [90, 17, -10]]; // left %, seconds, delay
const ARCH = "M1 230V196A62 62 0 0 1 36 140A66 66 0 0 1 94 92A76 76 0 0 1 172 62A74 74 0 0 1 246 42Q284 34 300 4Q316 34 354 42A74 74 0 0 1 428 62A76 76 0 0 1 506 92A66 66 0 0 1 564 140A62 62 0 0 1 599 196V230";

interface TemplateProps {
  wedding: WeddingData;
  guest?: Guest | null;
  skipEnvelope?: boolean;
}

/** The main event's date, hidden under rose petals the guest brushes aside. */
function DateReveal({ event }: { event: WeddingEvent }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [revealed, setRevealed] = useState(false);
  const reduceMotion = useReducedMotion();
  const covered = !revealed && !reduceMotion;

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    type Petal = { x: number; y: number; vx: number; vy: number; a: number; va: number; size: number; img: HTMLImageElement };
    let petals: Petal[] = [];
    let w = 0, h = 0, frame = 0;

    const draw = () => {
      ctx.clearRect(0, 0, w, h);
      for (const p of petals) {
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.a);
        ctx.shadowColor = "rgba(90,40,40,.28)";
        ctx.shadowBlur = 5;
        ctx.drawImage(p.img, -p.size / 2, -p.size / 2, p.size, p.size);
        ctx.restore();
      }
    };
    const step = () => {
      let moving = false;
      for (const p of petals) {
        p.x += p.vx; p.y += p.vy; p.a += p.va;
        p.vx *= 0.93; p.vy *= 0.93; p.va *= 0.93;
        if (Math.abs(p.vx) + Math.abs(p.vy) > 0.08) moving = true;
      }
      draw();
      // Clear enough to read: few petals left over the middle, where the date is.
      const left = petals.filter((p) => Math.abs(p.x / w - 0.5) < 0.34 && Math.abs(p.y / h - 0.5) < 0.26).length;
      if (petals.length && left < petals.length * 0.09) setRevealed(true);
      frame = moving ? requestAnimationFrame(step) : 0;
    };

    const images = [1, 2, 3].map((n) => Object.assign(new Image(), { src: art(`petal-${n}`) }));
    const scatter = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      w = canvas.offsetWidth; h = canvas.offsetHeight;
      if (!w || !h) return;
      canvas.width = w * dpr; canvas.height = h * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      petals = [];
      const gap = 25;
      for (let y = 20; y < h - 8; y += gap)
        for (let x = 20; x < w - 8; x += gap) {
          if (((x - w / 2) / (w / 2 - 38)) ** 4 + ((y - h / 2) / (h / 2 - 38)) ** 4 > 1) continue; // a heap, not a rectangle
          petals.push({
            x: x + (Math.random() - 0.5) * gap, y: y + (Math.random() - 0.5) * gap, vx: 0, vy: 0,
            a: Math.random() * 6.3, va: 0, size: 48 + Math.random() * 20, img: images[Math.floor(Math.random() * 3)],
          });
        }
      petals.sort(() => Math.random() - 0.5);
      draw();
    };
    const brush = (e: PointerEvent) => {
      const box = canvas.getBoundingClientRect(); // scaled in the dashboard preview
      const x = ((e.clientX - box.left) / box.width) * w, y = ((e.clientY - box.top) / box.height) * h;
      const reach = e.type === "pointerdown" ? 78 : 58;
      for (const p of petals) {
        const dx = p.x - x, dy = p.y - y, d = Math.hypot(dx, dy) || 1;
        if (d > reach) continue;
        const push = (1 - d / reach) * 9 + 2;
        p.vx += (dx / d) * push; p.vy += (dy / d) * push; p.va += (Math.random() - 0.5) * 0.3;
      }
      if (!frame) frame = requestAnimationFrame(step);
    };

    let alive = true;
    const observer = new ResizeObserver(scatter);
    Promise.all(images.map((i) => i.decode().catch(() => {}))).then(() => alive && observer.observe(canvas));
    canvas.addEventListener("pointerdown", brush);
    canvas.addEventListener("pointermove", brush);
    return () => {
      alive = false;
      observer.disconnect();
      cancelAnimationFrame(frame);
      canvas.removeEventListener("pointerdown", brush);
      canvas.removeEventListener("pointermove", brush);
    };
  }, [reduceMotion]);

  return (
    <section className={s.date}>
      <h2 data-adj="date-heading" className={`${s.display} ${s.heading}`}><Wording k="date-heading">Save the date</Wording></h2>
      <div className={s.tray}>
        <p data-adj="date-text" data-item={event.event_id} className={`${s.display} ${s.trayDate}`}>{event.date_display}</p>
        {event.time_display && <p className="mt-2 text-2xl">{event.time_display}</p>}
        {event.location_details && <p className="mt-1 text-xl italic">{event.location_details.split(",")[0]}</p>}
        {!reduceMotion && <canvas ref={canvasRef} aria-hidden className={revealed ? s.gone : undefined} />}
      </div>
      <p className="min-h-[2.8em]">
        {covered && <>Brush the petals aside, or <button type="button" className={s.link} onClick={() => setRevealed(true)}>show the date</button></>}
      </p>
    </section>
  );
}

function VineEvent({ event, seats, index }: { event: WeddingEvent; seats?: number; index: number }) {
  const [open, setOpen] = useState(false);
  const [venue, ...address] = (event.location_details ?? "").split(",");
  return (
    <motion.article data-adj="event-card" data-item={event.event_id} className={`${s.event} ${index % 2 ? s.flip : ""} ${open ? s.open : ""}`} onViewportEnter={() => setOpen(true)} viewport={{ once: true, margin: "0px 0px -45% 0px" }}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={art(ROSES[index % 3])} alt="" data-adj="event-flower" className={s.bloom} />
      <div className={s.card}>
        <div data-adj="event-art" className={s.window}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={event.image_url ? cldImagePreset(event.image_url, "card") : withBasePath(`/invite-emblem-${getEventEmblem(event, "rose")}.webp`)}
            alt="" loading="lazy" decoding="async" className={event.image_url ? s.cover : undefined}
          />
        </div>
        <div data-panel className={s.cardText}>
          <h3 data-adj="event-name" className={`${s.display} ${s.eventName}`}>{event.event_name}</h3>
          <p data-adj="event-when" className={s.when}>{event.date_display}{event.date_display && event.time_display && ", "}<span className="whitespace-pre">{event.time_display}</span></p>
          {event.description && <p data-adj="event-description" className="whitespace-pre-line">{event.description}</p>}
          {event.location_details && <p data-adj="event-venue" className={s.venue}><strong>{venue}</strong>{address.join(",").trim()}</p>}
          {event.parking_note && <p className="italic" data-adj="event-parking">{event.parking_note}</p>}
          <DressCodeBlock dressCode={event.dress_code} variant="rose" />
          {typeof seats === "number" && <p data-adj="event-seats" className={s.seats}>{seats} {seats === 1 ? "seat" : "seats"} reserved for you</p>}
          {event.maps_url && <a data-adj="event-map" className={s.button} href={event.maps_url} target="_blank" rel="noopener noreferrer"><Wording k="event-map">Open in Maps</Wording></a>}
        </div>
      </div>
    </motion.article>
  );
}

function VinePath({ events, scroller, children }: { events: WeddingEvent[]; scroller: React.RefObject<HTMLDivElement | null>; children: React.ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const { scrollYProgress } = useScroll({ target: ref, container: scroller, offset: ["start 0.75", "end 0.75"] });
  const clipPath = useTransform(scrollYProgress, (v) => `inset(0 0 ${(1 - v) * 100}% 0)`);
  return (
    <div ref={ref} className={s.path}>
      {events.length > 0 && <motion.span className={s.vine} style={{ clipPath }} aria-hidden />}
      {children}
    </div>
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
      <div data-adj="countdown" className={s.digits}>
        {Object.entries(left).map(([unit, n]) => <span key={unit}><b>{n}</b>{n === 1 ? unit.slice(0, -1) : unit}</span>)}
      </div>
    </div>
  );
}

function Farewell({ wedding, logo, main }: { wedding: WeddingData; logo: string; main?: WeddingEvent }) {
  const { first, second } = coupleOrder(wedding.couple);
  const [showers, setShowers] = useState(0);
  const petals = useMemo(() => Array.from({ length: 34 }, (_, i) => ({
    img: (i % 3) + 1,
    style: {
      "--x": `${Math.random() * 100}%`, "--w": `${22 + Math.random() * 26}px`, "--t": `${3.5 + Math.random() * 3}s`, "--d": `${Math.random() * 1.4}s`,
      "--dx": `${Math.random() * 24 - 12}cqw`, "--r": `${Math.random() * 900 - 450}deg`,
    } as React.CSSProperties,
  // eslint-disable-next-line react-hooks/exhaustive-deps
  })), [showers]);
  return (
    <footer className={s.farewell} style={{ "--night-m": `url(${art("night-m")})`, "--night-d": `url(${art("night-d")})` } as React.CSSProperties}>
      <div className={s.night} aria-hidden />
      <div>
        {main && <Countdown event={main} createdAt={wedding.created_at} />}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={logo} alt="" loading="lazy" data-adj="footer-logo" className={s.crest} />
        <p data-adj="footer-blessing"><Wording k="footer-blessing">Your blessings are the only gift we desire</Wording></p>
        <p data-adj="footer-names" className={s.script}>{first.name} &amp; {second.name}</p>
        <button type="button" data-adj="footer-button" className={s.button} onClick={() => setShowers(showers + 1)}><Wording k="footer-button">Shower them with petals</Wording></button>
      </div>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {showers > 0 && petals.map((p, i) => <img key={`${showers}-${i}`} src={art(`petal-${p.img}`)} alt="" className={s.shower} style={p.style} />)}
    </footer>
  );
}

export default function RoseCourtTemplate({ wedding, guest, skipEnvelope = false }: TemplateProps) {
  const [showIntro, setShowIntro] = useState(!skipEnvelope);
  const [isMuted, setIsMuted] = useState(false);
  const audioRef = useRef<HTMLAudioElement>(null);
  const scrollerRef = useRef<HTMLDivElement>(null);
  const ambient = useMemo(() => getAmbient(wedding), [wedding]);
  const events = useMemo(() => getVisibleEvents(wedding.events, guest), [wedding.events, guest]);
  const main = getMainEvent(events);

  const { signoff_names } = wedding.couple;
  const { first, second, families } = coupleOrder(wedding.couple);
  const logo = cldImagePreset(wedding.assets.logo_image, "logo") || art("crest");
  const photo = wedding.assets.hero_image && !wedding.assets.hero_image.endsWith(DEFAULT_HERO) ? cldImagePreset(wedding.assets.hero_image, "hero") : "";
  const vars = {
    "--hero-m": `url(${photo || art("hero-m")})`, "--hero-d": `url(${photo || art("hero-d")})`,
    "--tile": `url(${art("tile")})`, "--vine": `url(${art("vine")})`,
    "--len": Math.max(first.name.length, second.name.length, 5), "--both": first.name.length + second.name.length + 3, // long names set smaller
  } as React.CSSProperties;
  const rise = (delay: number) => ({ initial: { opacity: 0, y: 14 }, animate: showIntro ? {} : { opacity: 1, y: 0 }, transition: { duration: 1.1, delay } });
  const write = `${s.write} ${showIntro ? "" : s.written}`;

  return (
    <div className={`${display.variable} ${script.variable} ${body.variable}`} style={vars}>
      {wedding.assets.audio_url && <audio ref={audioRef} src={cldVideo(wedding.assets.audio_url)} loop muted={isMuted} />}
      <AnimatePresence>
        {showIntro && (
          <FilmIntro key="intro" name="rose-court-intro" label={`Open the invitation from ${first.name} and ${second.name}`} audioRef={audioRef}
            introVideo={wedding.assets.intro_video} introBg={wedding.assets.intro_bg} onOpen={() => setShowIntro(false)}>
            <span className={s.prompt}>
              <span className={s.medal}>
                <span>{guest?.name ? `${guest.name}, you are invited by` : "You are invited by"}</span>
                <span className={s.medalNames}>{first.name} &amp; {second.name}</span>
                <span className={s.tap}>Tap to part the flowers</span>
              </span>
            </span>
          </FilmIntro>
        )}
      </AnimatePresence>

      <div className={s.root} inert={showIntro}>
        {!showIntro && wedding.assets.audio_url && <MusicButton isMuted={isMuted} onToggle={() => setIsMuted(!isMuted)} className={s.fab} />}
        <div ref={scrollerRef} className={s.scroller}>
          <section className={`${s.hero} ${photo ? s.photo : ""}`}>
            <div className={s.heroArt} aria-hidden />
            {!showIntro && DRIFT.map(([left, secs, delay], i) => (
              // eslint-disable-next-line @next/next/no-img-element
              <img key={left} src={art(`petal-${(i % 3) + 1}`)} alt="" className={s.drift} style={{ left: `${left}%`, animationDuration: `${secs}s`, animationDelay: `${delay}s` }} />
            ))}
            <div className={s.heroText}>
              <motion.p {...rise(0.2)} data-adj="hero-intro"><Wording k="hero-intro">Together with their families</Wording></motion.p>
              <h1 data-adj="hero-names" className={`${s.script} ${s.heroNames}`}>
                <span className={write} style={{ animationDelay: "0.5s" }}>{first.name}</span>{" "}
                <span className={write} style={{ animationDelay: "1.6s" }}>&amp; {second.name}</span>
              </h1>
              {main?.location_details && <motion.p data-adj="hero-venue" data-item={main.event_id} {...rise(2.6)}>{main.location_details.split(",")[0]}</motion.p>}
            </div>
            <motion.div className={s.heroFoot} {...rise(2.9)}>
              {guest?.name && <p data-adj="hero-guest" className={s.heroGuest}><span data-adj="hero-guest-line" className="inline-block"><Wording k="hero-guest-line">An invitation for</Wording></span> <strong>{guest.name}</strong></p>}
              <a href="#invitation" className={s.scrollCue} aria-label="Read the invitation">
                <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M5 9l7 7 7-7" /></svg>
              </a>
            </motion.div>
          </section>

          <section id="invitation" className={s.invite}>
            <div className={s.arch}>
              <svg viewBox="0 0 600 230" aria-hidden>
                <path d={ARCH} fill="#fbf7ec" stroke="#b08d4a" strokeWidth="2" />
                <path d={ARCH} transform="translate(15 11.5) scale(.95)" fill="none" stroke="#b08d4a" strokeOpacity=".6" strokeWidth="1" />
              </svg>
              {/* eslint-disable @next/next/no-img-element */}
              <img src={art("rose-ivory")} alt="" className={s.spray} style={{ left: "-1%", top: 4, transform: "rotate(40deg) scale(.8)" }} />
              <img src={art("rose")} alt="" className={s.spray} style={{ left: "-4%", top: "clamp(44px, 11cqw, 84px)" }} />
              <img src={art("rose-blush")} alt="" className={s.spray} style={{ right: "-1%", top: 4, transform: "rotate(80deg) scale(.8)" }} />
              <img src={art("rose")} alt="" className={s.spray} style={{ right: "-4%", top: "clamp(44px, 11cqw, 84px)", transform: "scaleX(-1)" }} />
              {/* eslint-enable @next/next/no-img-element */}
              <div className={s.archBody}>
                <div className={s.archText}>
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
                    <h2 data-adj={`${first.side}-name`} className={`${s.script} ${s.coupleName}`}>{first.name.trim()}</h2>
                    {first.parents && <small data-adj={`${first.side}-parents`}>{first.childOf} {first.parents}</small>}
                    <i data-adj="ampersand" className={s.display}>&amp;</i>
                    <h2 data-adj={`${second.side}-name`} className={`${s.script} ${s.coupleName}`}>{second.name.trim()}</h2>
                    {second.parents && <small data-adj={`${second.side}-parents`}>{second.childOf} {second.parents}</small>}
                  </div>
                  {guest?.custom_note?.trim() && <p className={s.note}>{guest.custom_note.trim()}</p>}
                  <RenderCustomText adj="closing-message" data={wedding.theme_texts?.closing_message} defaultColor="" defaultText="As they embark on their journey of love and togetherness, your presence will make their special day even more memorable." />
                  {!!signoff_names?.length && (
                    <p data-adj="signoff" className={s.signoff}><span data-adj="signoff-heading" className="block"><Wording k="signoff-heading">With best compliments</Wording></span> {signoff_names.map((n, i) => <strong key={i}>{n}</strong>)}</p>
                  )}
                </div>
              </div>
            </div>
          </section>

          {main?.date_display && <DateReveal event={main} />}
          <div className={s.story}><StorySection wedding={wedding} variant="rose" /></div>

          <section id="events" className={s.events}>
            <AmbientBackground transparent currentTheme={ambient.theme} customParticleUrl={cldImagePreset(ambient.particleUrl, "particle") || undefined} />
            <div className={s.eventsInner}>
              <h2 data-adj="events-heading" className={`${s.display} ${s.heading}`}><Wording k="events-heading">The celebrations</Wording></h2>
              {events.length === 0 && <p className="mt-8 text-center text-white">Event details will be shared soon.</p>}
              <VinePath events={events} scroller={scrollerRef}>
                {groupEvents(events).map((group) => (
                  <div key={group.events[0].event_id}>
                    {group.title && group.title.toLowerCase() !== group.events[0].event_name.trim().toLowerCase() && <h3 data-adj="event-group" data-item={group.events.map((e) => e.event_id).join(" ")} className={`${s.display} ${s.groupTitle}`}>{group.title}</h3>}
                    {group.events.map((event) => (
                      <VineEvent key={event.event_id} event={event} index={events.indexOf(event)} seats={wedding.show_seat_counts !== false ? getGuestEventSeats(event, guest) : undefined} />
                    ))}
                  </div>
                ))}
              </VinePath>
            </div>
          </section>

          <RsvpSection wedding={wedding} guest={guest} variant="rose" />
          <Farewell wedding={wedding} logo={logo} main={main} />
        </div>
      </div>
    </div>
  );
}
