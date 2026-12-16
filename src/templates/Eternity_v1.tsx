"use client";

/**
 * TEMPLATE: Eternity_v1 ("Eternity")
 * Modern and quiet: two linked wedding bands on bordeaux lacquer, filmed like a jewellery
 * campaign. The camera pulls back from the stones to the hero, each event is led by its
 * day in hairline numerals, and the guest can turn the rings at the end.
 * Same WeddingData/Guest contract as the other templates.
 */

import { useMemo, useRef, useState } from "react";
import { AnimatePresence, motion, useMotionValueEvent, useReducedMotion, useScroll } from "framer-motion";
import { Hanken_Grotesk, Italiana } from "next/font/google";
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
import { getAmbient, getEventDate, getGuestEventSeats, getMainEvent, getVisibleEvents } from "@/lib/templateEvents";
import s from "./Eternity_v1.module.css";

const display = Italiana({ weight: "400", subsets: ["latin"], variable: "--tpl-display", display: "swap" });
const body = Hanken_Grotesk({ style: ["normal", "italic"], subsets: ["latin"], variable: "--font-body", display: "swap" });

const art = (name: string) => withBasePath(`/eternity-${name}.webp`);
const DEFAULT_HERO = "/eternity-hero-m.webp";
const DEFAULT_LOGO = "/eternity-crest.webp";
const ANGLES = 36; // frames in eternity-turn.webp, a 6 x 6 sheet

interface TemplateProps {
  wedding: WeddingData;
  guest?: Guest | null;
  skipEnvelope?: boolean;
}

function DayEvent({ event, seats, createdAt }: { event: WeddingEvent; seats?: number; createdAt: string }) {
  const [open, setOpen] = useState(false);
  const day = getEventDate(event, createdAt)?.getDate();
  const [venue, ...address] = (event.location_details ?? "").split(",");
  const group = event.event_group?.trim();
  return (
    <motion.article data-adj="event-card" data-item={event.event_id} className={`${s.event} ${open ? s.open : ""}`} onViewportEnter={() => setOpen(true)} viewport={{ once: true, amount: 0.25 }}>
      <div data-adj="event-when" className={s.when}>
        {day && <div className={s.day} aria-hidden><span>{day}</span></div>}
        <p><strong>{event.date_display}</strong>{event.time_display}</p>
      </div>
      <div data-panel>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {event.image_url && <img data-adj="event-art" src={cldImagePreset(event.image_url, "card")} alt="" loading="lazy" decoding="async" className={s.photo} />}
        {group && group.toLowerCase() !== event.event_name.trim().toLowerCase() && <p data-adj="event-group" className={s.group}>{group}</p>}
        <h3 data-adj="event-name" className={`${s.display} ${s.eventName}`}>{event.event_name}</h3>
        {event.description && <p data-adj="event-description" className={s.desc}>{event.description}</p>}
        <DressCodeBlock dressCode={event.dress_code} variant="eternity" />
      </div>
      <div className={s.venue}>
        {event.location_details && <p data-adj="event-venue"><strong>{venue}</strong>{address.join(",").trim()}</p>}
        {event.parking_note && <p data-adj="event-parking">{event.parking_note}</p>}
        {typeof seats === "number" && <p data-adj="event-seats" className={s.seats}>{seats} {seats === 1 ? "seat" : "seats"} reserved for you</p>}
        {event.maps_url && <a data-adj="event-map" className={s.button} href={event.maps_url} target="_blank" rel="noopener noreferrer"><Wording k="event-map">Open in Maps</Wording></a>}
      </div>
    </motion.article>
  );
}

function Countdown({ event, createdAt }: { event: WeddingEvent; createdAt: string }) {
  const date = useMemo(() => getEventDate(event, createdAt), [event, createdAt]);
  const left = useCountdown(date);
  if (!left) return null;
  return (
    <section className={s.count} role="timer">
      <div className={s.wrap}>
        <h2 data-adj="countdown-heading" className={`${s.display} ${s.heading}`}><Wording k="countdown-heading">Counting down</Wording></h2>
        <p data-adj="countdown-event" data-item={event.event_id}>to {event.event_name}, {event.date_display}</p>
        <div data-adj="countdown" className={s.units}>
          {Object.entries(left).map(([unit, n]) => (
            <div key={unit} className={s.unit}><b>{n}</b>{n === 1 ? unit.slice(0, -1) : unit}</div>
          ))}
        </div>
      </div>
    </section>
  );
}

/** The rings turn as the page scrolls, until the guest takes hold of them. */
function Rings({ scroller }: { scroller: React.RefObject<HTMLDivElement | null> }) {
  const ref = useRef<HTMLDivElement>(null);
  const held = useRef(false);
  const [angle, setAngle] = useState(0);
  const reduceMotion = useReducedMotion();
  const { scrollYProgress } = useScroll({ container: scroller, target: ref, offset: ["start end", "end start"] });
  useMotionValueEvent(scrollYProgress, "change", (p) => { if (!held.current && !reduceMotion) setAngle(Math.round(p * (ANGLES - 1))); });
  return (
    <div>
      <div ref={ref} data-adj="rings-art" className={s.turn}>
        <div className={s.rings} style={{ backgroundPosition: `${(angle % 6) * 20}% ${Math.floor(angle / 6) * 20}%` }} aria-hidden />
        <input type="range" min={0} max={ANGLES - 1} value={angle} aria-label="Turn the rings" aria-valuetext={`${angle * 10} degrees`}
          onChange={(e) => { held.current = true; setAngle(+e.target.value); }} />
      </div>
      <p className={s.hint}>Drag to turn the rings</p>
    </div>
  );
}

export default function EternityTemplate({ wedding, guest, skipEnvelope = false }: TemplateProps) {
  const [showIntro, setShowIntro] = useState(!skipEnvelope);
  const [isMuted, setIsMuted] = useState(false);
  const audioRef = useRef<HTMLAudioElement>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const ambient = useMemo(() => getAmbient(wedding), [wedding]);
  const events = useMemo(() => getVisibleEvents(wedding.events, guest), [wedding.events, guest]);
  const main = getMainEvent(events);

  const { signoff_names } = wedding.couple;
  const { first, second, families } = coupleOrder(wedding.couple);
  const logo = wedding.assets.logo_image && !wedding.assets.logo_image.endsWith(DEFAULT_LOGO) ? cldImagePreset(wedding.assets.logo_image, "logo") : "";
  const photo = wedding.assets.hero_image && !wedding.assets.hero_image.endsWith(DEFAULT_HERO) ? cldImagePreset(wedding.assets.hero_image, "hero") : "";
  const vars = {
    "--hero-m": `url(${photo || art("hero-m")})`, "--hero-d": `url(${photo || art("hero-d")})`,
    "--detail": `url(${art("detail")})`, "--turn": `url(${art("turn")})`,
    "--intro-bg": "#2b060d",
    "--len": Math.max(first.name.length, second.name.length + 2, 6), // long names set smaller
  } as React.CSSProperties;
  const line = (text: string, delay: number) => (
    <span className={s.mask}>
      <motion.span initial={{ y: "110%" }} animate={showIntro ? {} : { y: 0 }} transition={{ duration: 1.2, delay, ease: [0.2, 0.8, 0.2, 1] }}>{text}</motion.span>
    </span>
  );
  const fade = (delay: number) => ({ initial: { opacity: 0 }, animate: showIntro ? {} : { opacity: 1 }, transition: { duration: 1.2, delay } });

  return (
    <div className={`${display.variable} ${body.variable}`} style={vars}>
      {wedding.assets.audio_url && <audio ref={audioRef} src={cldVideo(wedding.assets.audio_url)} loop muted={isMuted} />}
      <AnimatePresence>
        {showIntro && (
          <FilmIntro key="intro" name="eternity-intro" label={`Open the invitation from ${first.name} and ${second.name}`} audioRef={audioRef}
            introVideo={wedding.assets.intro_video} introBg={wedding.assets.intro_bg} onOpen={() => setShowIntro(false)}>
            <span className={s.prompt}>
              <span>{guest?.name ? `${guest.name}, you are invited by` : "You are invited by"}</span>
              <span className={s.promptNames}><span>{first.name}</span><span>&amp; {second.name}</span></span>
              <span className={s.tap}>Open invitation</span>
            </span>
          </FilmIntro>
        )}
      </AnimatePresence>

      <div className={s.root} inert={showIntro}>
        {!showIntro && wedding.assets.audio_url && <MusicButton isMuted={isMuted} onToggle={() => setIsMuted(!isMuted)} className={s.fab} />}
        <div ref={scroller} className={s.scroller}>
          <section className={s.hero}>
            <div className={`${s.heroArt} ${photo ? s.heroPhoto : ""}`} aria-hidden />
            <div className={s.heroText}>
              <motion.p {...fade(0.2)} data-adj="hero-intro"><Wording k="hero-intro">Together with their families</Wording></motion.p>
              <h1 data-adj="hero-names" className={`${s.display} ${s.heroNames}`}>{line(first.name, 0.3)} {line(`& ${second.name}`, 0.45)}</h1>
              {main?.date_display && <motion.p data-adj="hero-date" data-item={main.event_id} {...fade(1)}>{main.date_display}</motion.p>}
              <motion.div className={s.heroFoot} {...fade(1.3)}>
                <p data-adj="hero-guest" className={s.heroGuest}>{guest?.name ? <><span data-adj="hero-guest-line" className="inline-block"><Wording k="hero-guest-line">An invitation for</Wording></span> <strong>{guest.name}</strong></> : "You are invited"}</p>
                <a href="#invitation" className={s.scrollCue} aria-label="Read the invitation">
                  <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M12 4v16M6 14l6 6 6-6" /></svg>
                </a>
              </motion.div>
            </div>
          </section>

          <section id="invitation" className={s.invite}>
            <div className={s.inviteText}>
              {wedding.religious_header && (
                <p data-adj="religious-header" className={`leading-relaxed mb-8 whitespace-pre-line ${wedding.religious_header_style?.color || "text-[#b08d55]"} ${wedding.religious_header_style?.fontSize || "text-xl"}`}>{wedding.religious_header}</p>
              )}
              <RenderCustomText adj="blessing-intro" data={wedding.theme_texts?.blessing_intro} defaultColor="" defaultItalic={false} defaultText="With the divine grace & blessings of," />
              {!!families.length && <p data-adj="families" className={s.families}>{families.map((f, i) => <span key={i} data-adj={f.adj} className="block">{f.name}</span>)}</p>}
              <RenderCustomText adj="main-invite" data={wedding.theme_texts?.main_invite} defaultColor="" defaultItalic={false} defaultText="we warmly seek your gracious presence and blessings as we celebrate the union of two hearts and families." />
              <p data-adj="guest-line" className={s.guestLine}><span data-adj="invite-line" className="block"><Wording k="invite-line">We cordially invite</Wording></span><strong data-adj="guest-name">{guest?.name || "You"}</strong></p>
              <p data-adj="occasion-line" className="mb-6"><Wording k="occasion-line">to grace the {wedding.occasion_label || "wedding ceremony"} of</Wording></p>
              <div className={s.person}>
                <h2 data-adj={`${first.side}-name`} className={s.display}>{first.name.trim()}</h2>
                {first.parents && <p data-adj={`${first.side}-parents`}>{first.childOf} {first.parents}</p>}
              </div>
              <div className={s.person}>
                <h2 data-adj={`${second.side}-name`} className={s.display}>{second.name.trim()}</h2>
                {second.parents && <p data-adj={`${second.side}-parents`}>{second.childOf} {second.parents}</p>}
              </div>
              {guest?.custom_note?.trim() && <p className={s.note}>{guest.custom_note.trim()}</p>}
              <div className={s.closing}>
                <RenderCustomText adj="closing-message" data={wedding.theme_texts?.closing_message} defaultColor="" defaultItalic={false} defaultText="As they embark on their journey of love and togetherness, your presence will make their special day even more memorable." />
              </div>
              {!!signoff_names?.length && (
                <p data-adj="signoff" className={s.signoff}><span data-adj="signoff-heading" className="block"><Wording k="signoff-heading">With best compliments</Wording></span> {signoff_names.map((n, i) => <strong key={i}>{n}</strong>)}</p>
              )}
            </div>
            <div className={s.detail} aria-hidden />
          </section>

          <div className={s.story}><StorySection wedding={wedding} variant="eternity" /></div>

          <section id="events" className={s.events}>
            <AmbientBackground transparent currentTheme={ambient.theme} customParticleUrl={cldImagePreset(ambient.particleUrl, "particle") || undefined} />
            <div className={`${s.wrap} ${s.eventsInner}`}>
              <h2 data-adj="events-heading" className={`${s.display} ${s.heading}`}><Wording k="events-heading">The celebrations</Wording></h2>
              {events.length === 0 && <p className="mt-8">Event details will be shared soon.</p>}
              <div className={s.list}>
                {events.map((event) => (
                  <DayEvent key={event.event_id} event={event} createdAt={wedding.created_at} seats={wedding.show_seat_counts !== false ? getGuestEventSeats(event, guest) : undefined} />
                ))}
              </div>
            </div>
          </section>
          {main && <Countdown event={main} createdAt={wedding.created_at} />}

          <RsvpSection wedding={wedding} guest={guest} variant="eternity" />

          <footer className={s.farewell}>
            <div className={s.wrap}>
              <Rings scroller={scroller} />
              <div className={s.parting}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                {logo && <img src={logo} alt="" loading="lazy" data-adj="footer-logo" className={s.crest} />}
                <p data-adj="footer-blessing"><Wording k="footer-blessing">Your blessings are the only gift we desire</Wording></p>
                <h2 data-adj="footer-names" className={`${s.display} ${s.farewellNames}`}><span>{first.name}</span> <span>&amp; {second.name}</span></h2>
              </div>
            </div>
          </footer>
        </div>
      </div>
    </div>
  );
}
