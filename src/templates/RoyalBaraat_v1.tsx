"use client";

/**
 * TEMPLATE: RoyalBaraat_v1 ("Royal Baraat")
 * The couple's flower-decked car drives through the palace gate. Each event is a velvet
 * scroll that unrolls as the guest scrolls, and the same car drives down a winding road
 * beside them. Same WeddingData/Guest contract as the other templates.
 */

import { useMemo, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion, useScroll, useSpring, useTransform } from "framer-motion";
import { Fondamento, Laila } from "next/font/google";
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
import s from "./RoyalBaraat_v1.module.css";

const display = Fondamento({ weight: "400", subsets: ["latin"], variable: "--tpl-display", display: "swap" });
const body = Laila({ weight: ["400", "600"], subsets: ["latin"], variable: "--font-body", display: "swap" });

const art = (name: string) => withBasePath(`/royal-baraat-${name}.webp`);
const DEFAULT_HERO = "/royal-baraat-hero-m.webp";

interface TemplateProps {
  wedding: WeddingData;
  guest?: Guest | null;
  skipEnvelope?: boolean;
}

type Scroller = React.RefObject<HTMLDivElement | null>;

/** The painted road repeats every 5 road-widths and swings 18.5% of its width to each side. */
const BEND = 5, SWING = 0.185;

function Car({ scroller }: { scroller: Scroller }) {
  const road = useRef<HTMLDivElement>(null);
  const still = useReducedMotion();
  const { scrollYProgress } = useScroll({ container: scroller, target: road, offset: ["start 0.3", "end 0.7"] });
  const drive = useSpring(scrollYProgress, { stiffness: 70, damping: 20, restDelta: 0.0001 });
  const transform = useTransform(drive, (p) => {
    const width = road.current?.offsetWidth ?? 0;
    if (!width) return "none";
    const y = width + p * (road.current!.offsetHeight - 2 * width); // never off either end of the road
    const turn = (2 * Math.PI * y) / (BEND * width);
    const heading = Math.atan((SWING * 2 * Math.PI * Math.cos(turn)) / BEND);
    return `translate(${SWING * width * Math.sin(turn)}px, ${y}px) translateY(-50%) rotate(${-heading}rad)`;
  });
  return (
    <div className={s.road} ref={road} aria-hidden>
      <motion.img src={art("car")} alt="" className={s.car} style={still ? undefined : { transform }} />
    </div>
  );
}

function VelvetScroll({ event, group, seats, flip, scroller, createdAt }: {
  event: WeddingEvent; group?: string; seats?: number; flip: boolean; scroller: Scroller; createdAt: string;
}) {
  const ref = useRef<HTMLElement>(null);
  const still = useReducedMotion();
  const { scrollYProgress } = useScroll({ container: scroller, target: ref, offset: ["start 0.9", "start 0.4"] });
  const open = useSpring(scrollYProgress, { stiffness: 90, damping: 24 });
  const date = useMemo(() => getEventDate(event, createdAt), [event, createdAt]);
  const [venue, ...address] = (event.location_details ?? "").split(",");
  return (
    // --open runs 0 to 1 with the scroll; the stylesheet falls back to 1, fully unrolled
    <motion.article data-adj="event-card" data-item={event.event_id} ref={ref} className={`${s.event} ${flip ? s.flip : ""}`} style={still ? undefined : ({ "--open": open } as object)}>
      {date && <p data-adj="event-day" className={`${s.display} ${s.day}`} aria-hidden><b>{date.getDate()}</b>{date.toLocaleDateString("en-GB", { month: "long" })}</p>}
      <div className={s.scroll}>
        <div data-panel className={s.velvet}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            data-adj="event-art"
            src={event.image_url ? cldImagePreset(event.image_url, "card") : withBasePath(`/invite-emblem-${getEventEmblem(event, "lotus")}.webp`)}
            alt="" decoding="async" className={event.image_url ? s.cover : s.emblem}
          />
          {group && <p data-adj="event-group" className={`${s.display} ${s.group}`}>{group}</p>}
          <h3 data-adj="event-name" className={`${s.display} ${s.eventName}`}>{event.event_name}</h3>
          <p data-adj="event-when" className={s.when}>{event.date_display}<span className="block">{event.time_display}</span></p>
          {event.description && <p data-adj="event-description" className="whitespace-pre-line">{event.description}</p>}
          {event.location_details && <p data-adj="event-venue" className={s.venue}><strong>{venue}</strong>{address.join(",").trim()}</p>}
          {event.parking_note && <p className="mt-2 italic" data-adj="event-parking">{event.parking_note}</p>}
          <DressCodeBlock dressCode={event.dress_code} variant="baraat" />
          {typeof seats === "number" && <p data-adj="event-seats" className={s.seats}>{seats} {seats === 1 ? "seat" : "seats"} reserved for you</p>}
          {event.maps_url && <a data-adj="event-map" className={s.button} href={event.maps_url} target="_blank" rel="noopener noreferrer"><Wording k="event-map">Open in Maps</Wording></a>}
        </div>
        <span className={s.roller} aria-hidden />
        <span className={`${s.roller} ${s.bottom}`} aria-hidden><i /><i /></span>
      </div>
    </motion.article>
  );
}

function Countdown({ event, createdAt }: { event: WeddingEvent; createdAt: string }) {
  const date = useMemo(() => getEventDate(event, createdAt), [event, createdAt]);
  const left = useCountdown(date);
  if (!left) return null;
  return (
    <section className={s.count}>
      <h2 data-adj="countdown-heading" className={`${s.display} ${s.heading}`}><Wording k="countdown-heading">The baraat arrives in</Wording></h2>
      <p data-adj="countdown-event" data-item={event.event_id}>{event.event_name}, {event.date_display}</p>
      <div data-adj="countdown" className={s.seals} role="timer">
        {Object.entries(left).map(([unit, n]) => <div key={unit}><b className={s.seal}>{n}</b>{n === 1 ? unit.slice(0, -1) : unit}</div>)}
      </div>
    </section>
  );
}

export default function RoyalBaraatTemplate({ wedding, guest, skipEnvelope = false }: TemplateProps) {
  const [showIntro, setShowIntro] = useState(!skipEnvelope);
  const [isMuted, setIsMuted] = useState(false);
  const audioRef = useRef<HTMLAudioElement>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const ambient = useMemo(() => getAmbient(wedding), [wedding]);
  const events = useMemo(() => getVisibleEvents(wedding.events, guest), [wedding.events, guest]);
  const main = getMainEvent(events);

  const { signoff_names } = wedding.couple;
  const { first, second, families } = coupleOrder(wedding.couple);
  const logo = cldImagePreset(wedding.assets.logo_image, "logo") || art("crest");
  const photo = wedding.assets.hero_image && !wedding.assets.hero_image.endsWith(DEFAULT_HERO) ? cldImagePreset(wedding.assets.hero_image, "hero") : "";
  const vars = {
    "--hero-m": `url(${photo || art("hero-m")})`, "--hero-d": `url(${photo || art("hero-d")})`,
    "--night-m": `url(${art("night-m")})`, "--night-d": `url(${art("night-d")})`,
    "--mandala": `url(${art("mandala")})`, "--road": `url(${art("road")})`, "--velvet": `url(${art("cloth")})`,
    "--roller": `url(${art("roller")})`, "--tassel": `url(${art("tassel")})`, "--seal": `url(${art("seal")})`,
    "--len": Math.max(first.name.length, second.name.length, 5), "--both": first.name.length + second.name.length + 2, // long names set smaller
  } as React.CSSProperties;
  const rise = (delay: number) => ({ initial: { opacity: 0, y: 14 }, animate: showIntro ? {} : { opacity: 1, y: 0 }, transition: { duration: 1.1, delay } });

  return (
    <div className={`${display.variable} ${body.variable}`} style={vars}>
      {wedding.assets.audio_url && <audio ref={audioRef} src={cldVideo(wedding.assets.audio_url)} loop muted={isMuted} />}
      <AnimatePresence>
        {showIntro && (
          <FilmIntro key="intro" name="royal-baraat-intro" label={`Open the invitation from ${first.name} and ${second.name}`} audioRef={audioRef}
            introVideo={wedding.assets.intro_video} introBg={wedding.assets.intro_bg} onOpen={() => setShowIntro(false)}>
            <span className={s.prompt}>
              <span className={s.placard}>
                <span>{guest?.name ? `${guest.name}, join the baraat of` : "Join the baraat of"}</span>
                <span className={s.placardNames}>{first.name} &amp; {second.name}</span>
                <span className={s.tap}>Tap to open the gate</span>
              </span>
            </span>
          </FilmIntro>
        )}
      </AnimatePresence>

      <div className={s.root} inert={showIntro}>
        {!showIntro && wedding.assets.audio_url && <MusicButton isMuted={isMuted} onToggle={() => setIsMuted(!isMuted)} className={s.fab} />}
        <div className={s.scroller} ref={scroller}>
          <section className={`${s.hero} ${photo ? s.photo : ""}`}>
            <div className={s.heroArt} aria-hidden />
            <div className={s.heroText}>
              <motion.div {...rise(0.3)}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={logo} alt="" data-adj="hero-logo" className={s.crest} />
                <p data-adj="hero-intro"><Wording k="hero-intro">Together with their families</Wording></p>
              </motion.div>
              <motion.h1 data-adj="hero-names" className={`${s.display} ${s.heroNames}`} {...rise(0.7)}>
                <span>{first.name}</span> <span><em>&amp;</em> {second.name}</span>
              </motion.h1>
              {main?.date_display && <motion.p data-adj="hero-date" data-item={main.event_id} {...rise(1.1)}>{main.date_display}</motion.p>}
              {guest?.name && <motion.p data-adj="hero-guest" className={s.heroGuest} {...rise(1.4)}><span data-adj="hero-guest-line" className="inline-block"><Wording k="hero-guest-line">An invitation for</Wording></span> <strong>{guest.name}</strong></motion.p>}
            </div>
            <motion.a href="#invitation" className={s.scrollCue} aria-label="Read the invitation" {...rise(1.7)}>
              <svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M5 9l7 7 7-7" /></svg>
            </motion.a>
          </section>

          <section id="invitation" className={s.invite}>
            <div className={s.column}>
              {wedding.religious_header && (
                <p data-adj="religious-header" className={`font-bold leading-relaxed mb-6 whitespace-pre-line ${wedding.religious_header_style?.color || "text-[#8c1230]"} ${wedding.religious_header_style?.fontSize || "text-2xl"}`}>{wedding.religious_header}</p>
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

          <div className={s.story}><StorySection wedding={wedding} variant="baraat" /></div>

          <section id="events" className={s.events}>
            <AmbientBackground transparent currentTheme={ambient.theme} customParticleUrl={cldImagePreset(ambient.particleUrl, "particle") || undefined} />
            <h2 data-adj="events-heading" className={`${s.display} ${s.heading}`}><Wording k="events-heading">The celebrations</Wording></h2>
            {events.length === 0 ? <p className="mt-8 text-center">Event details will be shared soon.</p> : (
              <div className={s.route}>
                <Car scroller={scroller} />
                {groupEvents(events).flatMap((group) => group.events.map((event, i) => (
                  <VelvetScroll key={event.event_id} event={event} scroller={scroller} createdAt={wedding.created_at} flip={events.indexOf(event) % 2 === 1}
                    group={i === 0 && group.title.toLowerCase() !== event.event_name.trim().toLowerCase() ? group.title : undefined}
                    seats={wedding.show_seat_counts !== false ? getGuestEventSeats(event, guest) : undefined} />
                )))}
              </div>
            )}
          </section>

          {main && <Countdown event={main} createdAt={wedding.created_at} />}
          <RsvpSection wedding={wedding} guest={guest} variant="baraat" />

          <footer className={s.farewell}>
            <div className={s.night} aria-hidden />
            <div className={s.farewellText}>
              <p data-adj="footer-blessing"><Wording k="footer-blessing">Your blessings are the only gift we desire</Wording></p>
              <h2 data-adj="footer-names" className={`${s.display} ${s.farewellNames}`}>{first.name} &amp; {second.name}</h2>
            </div>
          </footer>
        </div>
      </div>
    </div>
  );
}
