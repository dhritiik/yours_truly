"use client";

/**
 * TEMPLATE: Zardozi_v1 ("Zardozi")
 * Everything is embroidered: a gold cord unlaces and velvet panels part onto a stitched
 * garden, each event is sewn into its own hoop as it scrolls in, the day is ringed on a
 * stitched calendar, and guests send lanterns up over the same garden by night.
 * Same WeddingData/Guest contract as the other templates.
 */

import { useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Crimson_Pro, Elsie_Swash_Caps } from "next/font/google";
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
import s from "./Zardozi_v1.module.css";

const display = Elsie_Swash_Caps({ weight: "400", subsets: ["latin"], variable: "--tpl-display", display: "swap" });
const body = Crimson_Pro({ style: ["normal", "italic"], subsets: ["latin"], variable: "--font-body", display: "swap" });

const art = (name: string) => withBasePath(`/zardozi-${name}.webp`);
const DEFAULT_HERO = "/zardozi-hero-m.webp";

// The lanterns one press sends up: left %, width in px, seconds to cross the sky, seconds before it leaves, sideways drift in px.
const LANTERNS = [[50, 50, 13, 0, 24], [20, 40, 15, 0.5, -20], [80, 44, 14, 0.9, -28], [35, 28, 19, 1.5, 30], [66, 30, 18, 2, -24], [8, 32, 17, 2.6, 22], [92, 26, 20, 3.1, -18]];

interface TemplateProps {
  wedding: WeddingData;
  guest?: Guest | null;
  skipEnvelope?: boolean;
}

function HoopEvent({ event, seats, flip }: { event: WeddingEvent; seats?: number; flip: boolean }) {
  const [sewn, setSewn] = useState(false);
  const [venue, ...address] = (event.location_details ?? "").split(",");
  return (
    <motion.article data-adj="event-card" data-item={event.event_id} className={`${s.event} ${sewn ? s.sewn : ""} ${flip ? s.flip : ""}`} onViewportEnter={() => setSewn(true)} viewport={{ once: true, amount: 0.25 }}>
      <div data-adj="event-art" className={s.hoop}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={event.image_url ? cldImagePreset(event.image_url, "card") : art(getEventEmblem(event, "rose"))}
          alt="" loading="lazy" decoding="async" className={s.cloth}
        />
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={art("hoop")} alt="" loading="lazy" className={s.ring} />
      </div>
      <div data-panel className={s.details}>
        <h3 data-adj="event-name" className={`${s.display} ${s.eventName}`}>{event.event_name}</h3>
        <p data-adj="event-when" className={s.when}>{event.date_display}{event.date_display && event.time_display && ", "}<span className="whitespace-pre">{event.time_display}</span></p>
        {event.description && <p data-adj="event-description" className="whitespace-pre-line">{event.description}</p>}
        {event.location_details && (
          <p data-adj="event-venue" className={s.venue}><strong>{venue}</strong>{address.join(",").trim()}</p>
        )}
        {event.parking_note && <p className="italic" data-adj="event-parking">{event.parking_note}</p>}
        <DressCodeBlock dressCode={event.dress_code} variant="zardozi" />
        {typeof seats === "number" && <p data-adj="event-seats" className={s.seats}>{seats} {seats === 1 ? "seat" : "seats"} reserved for you</p>}
        {event.maps_url && <a data-adj="event-map" className={s.button} href={event.maps_url} target="_blank" rel="noopener noreferrer"><Wording k="event-map">Open in Maps</Wording></a>}
      </div>
    </motion.article>
  );
}

/** The main event's month, with that day ringed and the guest's other events marked. */
function SaveTheDate({ main, events, createdAt }: { main: WeddingEvent; events: WeddingEvent[]; createdAt: string }) {
  const [sewn, setSewn] = useState(false);
  const date = useMemo(() => getEventDate(main, createdAt), [main, createdAt]);
  const left = useCountdown(date);
  if (!date) return null;
  const [year, month] = [date.getFullYear(), date.getMonth()];
  const others = new Set(events.map((e) => getEventDate(e, createdAt)).filter((d) => d?.getMonth() === month && d.getFullYear() === year).map((d) => d!.getDate()));
  const blanks = new Date(year, month, 1).getDay();
  const days = new Date(year, month + 1, 0).getDate();
  return (
    <section className={s.saveDate}>
      <motion.div className={`${s.patch} ${sewn ? s.sewn : ""}`} onViewportEnter={() => setSewn(true)} viewport={{ once: true, amount: 0.4 }}>
        <h2 data-adj="date-heading" className={`${s.display} ${s.heading}`}><Wording k="date-heading">{date.toLocaleDateString("en-IN", { month: "long", year: "numeric" })}</Wording></h2>
        <p className="sr-only">{main.event_name}: {main.date_display}</p>
        <div className={s.month} aria-hidden>
          {["S", "M", "T", "W", "T", "F", "S"].map((d, i) => <b key={i}>{d}</b>)}
          {Array.from({ length: blanks }, (_, i) => <span key={`b${i}`} />)}
          {Array.from({ length: days }, (_, i) => i + 1).map((d) => (
            <span key={d} className={d === date.getDate() ? s.theDay : others.has(d) ? s.otherDay : undefined}>
              {d}
              {d === date.getDate() && <svg viewBox="0 0 60 60" fill="none"><path d="M31 5C14 4 5 15 5 30s11 26 26 25 25-12 24-27S44 6 27 8" stroke="currentColor" strokeWidth="3" strokeDasharray="6 3.4" strokeLinecap="round" /></svg>}
            </span>
          ))}
        </div>
        {left && (
          <>
            <p data-adj="countdown-event" data-item={main.event_id} className={s.until}>Until {main.event_name}</p>
            <div className={s.count} role="timer">
              {Object.entries(left).map(([unit, n]) => <div key={unit}><b>{n}</b>{n === 1 ? unit.slice(0, -1) : unit}</div>)}
            </div>
          </>
        )}
      </motion.div>
    </section>
  );
}

/** The lantern-lit close: the sky is empty until a guest sends the lanterns up. */
function Farewell({ names }: { names: string }) {
  const [sent, setSent] = useState<number[]>([]); // one id per lantern in the air
  const nextId = useRef(0);
  const send = () => {
    const ids = LANTERNS.map(() => nextId.current++);
    setSent((now) => [...now.slice(-3 * LANTERNS.length), ...ids]);
  };
  return (
    <footer className={s.farewell}>
      <div className={s.night} aria-hidden />
      <div className={s.sky} aria-hidden>
        {sent.map((id) => {
          const [left, width, seconds, delay, drift] = LANTERNS[id % LANTERNS.length];
          const shift = (Math.floor(id / LANTERNS.length) % 3) * 5; // so a second press does not trace the first
          return (
            <div key={id} className={s.flight} onAnimationEnd={() => setSent((now) => now.filter((other) => other !== id))}
              style={{ left: `${left > 50 ? left - shift : left + shift}%`, width, animationDuration: `${seconds}s`, animationDelay: `${delay}s`, "--drift": `${drift}px` } as React.CSSProperties}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <div className={s.lantern}><img src={art("lantern")} alt="" width={380} height={848} /></div>
            </div>
          );
        })}
      </div>
      <div className={s.farewellText}>
        <p data-adj="footer-blessing"><Wording k="footer-blessing">Your blessings are the only gift we desire</Wording></p>
        <h2 data-adj="footer-names" className={`${s.display} ${s.farewellNames}`}>{names}</h2>
        <button type="button" data-adj="footer-button" className={s.button} onClick={send}><Wording k="footer-button">Send up lanterns for them</Wording></button>
      </div>
      {/* Fetched with the section, so the first press shows them at once. */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={art("lantern")} alt="" width={1} height={1} loading="lazy" className={s.preload} />
    </footer>
  );
}

export default function ZardoziTemplate({ wedding, guest, skipEnvelope = false }: TemplateProps) {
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
    "--night-m": `url(${art("night-m")})`, "--night-d": `url(${art("night-d")})`,
    "--linen": `url(${art("linen")})`, "--silk": `url(${art("silk")})`, "--silk-green": `url(${art("silk-green")})`, "--border": `url(${art("border")})`,
    "--len": Math.max(first.name.length, second.name.length, 5), "--both": first.name.length + second.name.length + 2, // long names set smaller
  } as React.CSSProperties;
  const rise = (delay: number) => ({ initial: { opacity: 0, y: 14 }, animate: showIntro ? {} : { opacity: 1, y: 0 }, transition: { duration: 1.1, delay } });

  return (
    <div className={`${display.variable} ${body.variable}`} style={vars}>
      {wedding.assets.audio_url && <audio ref={audioRef} src={cldVideo(wedding.assets.audio_url)} loop muted={isMuted} />}
      <AnimatePresence>
        {showIntro && (
          <FilmIntro key="intro" name="zardozi-intro" label={`Open the invitation from ${first.name} and ${second.name}`} audioRef={audioRef}
            introVideo={wedding.assets.intro_video} introBg={wedding.assets.intro_bg} onOpen={() => setShowIntro(false)}>
            <span className={s.prompt}>
              <span className={s.label}>
                <span>{guest?.name ? `For ${guest.name}, from` : "An invitation from"}</span>
                <span className={s.labelNames}>{first.name} &amp; {second.name}</span>
              </span>
              <span className={s.tap}>Tap to unlace</span>
            </span>
          </FilmIntro>
        )}
      </AnimatePresence>

      <div className={s.root} inert={showIntro}>
        {!showIntro && wedding.assets.audio_url && <MusicButton isMuted={isMuted} onToggle={() => setIsMuted(!isMuted)} className={s.fab} />}
        <div className={s.scroller}>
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
            </div>
            <motion.div className={s.heroFoot} {...rise(1.5)}>
              {guest?.name && <p data-adj="hero-guest" className={s.heroGuest}><span data-adj="hero-guest-line" className="inline-block"><Wording k="hero-guest-line">An invitation for</Wording></span> <strong>{guest.name}</strong></p>}
              <a href="#invitation" className={s.scrollCue} aria-label="Read the invitation">
                <svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M5 9l7 7 7-7" /></svg>
              </a>
            </motion.div>
          </section>

          <section id="invitation" className={s.invite}>
            <div className={s.edging} aria-hidden />
            <div className={s.column}>
              {wedding.religious_header && (
                <p data-adj="religious-header" className={`font-bold leading-relaxed mb-6 whitespace-pre-line ${wedding.religious_header_style?.color || "text-[#9e2b3a]"} ${wedding.religious_header_style?.fontSize || "text-2xl"}`}>{wedding.religious_header}</p>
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

          <div className={s.story}><StorySection wedding={wedding} variant="zardozi" /></div>

          <section id="events" className={s.events}>
            <AmbientBackground transparent currentTheme={ambient.theme} customParticleUrl={cldImagePreset(ambient.particleUrl, "particle") || undefined} />
            <div className={s.edging} aria-hidden />
            <div className={s.eventsInner}>
              <h2 data-adj="events-heading" className={`${s.display} ${s.heading}`}><Wording k="events-heading">The celebrations</Wording></h2>
              {events.length === 0 && <p className="mt-8 text-center">Event details will be shared soon.</p>}
              {groupEvents(events).map((group) => (
                <div key={group.events[0].event_id}>
                  {group.title && group.title.toLowerCase() !== group.events[0].event_name.trim().toLowerCase() && <h3 data-adj="event-group" data-item={group.events.map((e) => e.event_id).join(" ")} className={`${s.display} ${s.groupTitle}`}>{group.title}</h3>}
                  {group.events.map((event) => (
                    <HoopEvent key={event.event_id} event={event} flip={events.indexOf(event) % 2 === 1} seats={wedding.show_seat_counts !== false ? getGuestEventSeats(event, guest) : undefined} />
                  ))}
                </div>
              ))}
            </div>
          </section>

          {main && <SaveTheDate main={main} events={events} createdAt={wedding.created_at} />}
          <RsvpSection wedding={wedding} guest={guest} variant="zardozi" />

          <Farewell names={`${first.name} & ${second.name}`} />
        </div>
      </div>
    </div>
  );
}
