"use client";

/**
 * TEMPLATE: Rajwada_v1 ("Rajwada")
 * A royal Rajasthani welcome: the guest walks through palace arches to a pink palace with
 * caparisoned elephants. Each event is a royal banner (nishan) that swings open from its
 * rod, pearls and tassels swaying, and the guest lights the palace at the end.
 * Same WeddingData/Guest contract as the other templates.
 */

import { useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Charm, Karla } from "next/font/google";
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
import s from "./Rajwada_v1.module.css";

const display = Charm({ weight: ["400", "700"], subsets: ["latin"], variable: "--tpl-display", display: "swap" });
const body = Karla({ style: ["normal", "italic"], subsets: ["latin"], variable: "--font-body", display: "swap" });

const art = (name: string) => withBasePath(`/rajwada-${name}.webp`);
const DEFAULT_HERO = "/rajwada-hero-m.webp";

interface TemplateProps {
  wedding: WeddingData;
  guest?: Guest | null;
  skipEnvelope?: boolean;
}

/** "13th February" with the ordinal raised, as on the printed banner. */
function DateText({ text }: { text: string }) {
  const [before, day, suffix, after] = text.split(/(\d)(st|nd|rd|th)\b/i);
  return day ? <>{before}{day}<sup>{suffix}</sup>{after}</> : <>{text}</>;
}

function BannerEvent({ event, seats, flip }: { event: WeddingEvent; seats?: number; flip: boolean }) {
  const [open, setOpen] = useState(false);
  const [venue, ...address] = (event.location_details ?? "").split(",");
  const group = event.event_group?.trim();
  return (
    <motion.article data-adj="event-card" data-item={event.event_id} className={`${s.event} ${flip ? s.flip : ""} ${open ? s.open : ""}`} onViewportEnter={() => setOpen(true)} viewport={{ once: true, amount: 0.25 }}>
      <div className={s.rod} aria-hidden />
      <div className={s.banner}>
        <div className={s.frame}>
          <div data-panel className={s.content}>
            <div data-adj="event-art" className={s.emblem}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={event.image_url ? cldImagePreset(event.image_url, "card") : withBasePath(`/invite-emblem-${getEventEmblem(event, "lotus")}.webp`)}
            alt="" loading="lazy" decoding="async" className={event.image_url ? s.cover : undefined}
          />
            </div>
            {group && group.toLowerCase() !== event.event_name.trim().toLowerCase() && <p data-adj="event-group" className={s.group}>{group}</p>}
            <h3 data-adj="event-name" className={`${s.display} ${s.eventName}`}>{event.event_name}</h3>
            <hr className={s.rule} />
            {event.date_display && <p data-adj="event-date" className={s.date}><DateText text={event.date_display} /></p>}
            {event.time_display && <p data-adj="event-time" className={s.time}>{event.time_display}</p>}
            {event.location_details && <p data-adj="event-venue" className={`${s.display} ${s.venue}`}>{venue}</p>}
            {address.length > 0 && <p data-adj="event-address">{address.join(",").trim()}</p>}
            {event.description && <p data-adj="event-description" className="mt-2 whitespace-pre-line">{event.description}</p>}
            {event.parking_note && <p className="mt-2 italic" data-adj="event-parking">{event.parking_note}</p>}
            <DressCodeBlock dressCode={event.dress_code} variant="rajwada" />
            {typeof seats === "number" && <p data-adj="event-seats" className={s.seats}>{seats} {seats === 1 ? "seat" : "seats"} reserved for you</p>}
            {event.maps_url && (
              <a data-adj="event-map" className={s.map} href={event.maps_url} target="_blank" rel="noopener noreferrer">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden><path d="M12 21s7-6.2 7-11.5A7 7 0 0 0 5 9.5C5 14.8 12 21 12 21z" /><circle cx="12" cy="9.5" r="2.6" /></svg>
                <Wording k="event-map">View on map</Wording>
              </a>
            )}
          </div>
        </div>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={art("tassels")} alt="" width={800} height={368} loading="lazy" className={s.tassels} />
      </div>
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
      <div data-adj="countdown" className={s.niches}>
        {Object.entries(left).map(([unit, n]) => (
          <div key={unit} className={s.niche}><b>{n}</b>{n === 1 ? unit.slice(0, -1) : unit}</div>
        ))}
      </div>
    </div>
  );
}

function Farewell({ names, logo }: { names: [string, string]; logo: string }) {
  const [lit, setLit] = useState(false);
  return (
    <footer className={s.farewell}>
      <div className={s.night} aria-hidden><div className={`${s.lights} ${lit ? s.lit : ""}`} /></div>
      <div>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={logo} alt="" loading="lazy" data-adj="footer-logo" className={s.crest} />
        <p data-adj="footer-blessing"><Wording k="footer-blessing">Your blessings are the only gift we desire</Wording></p>
        <h2 data-adj="footer-names" className={`${s.display} ${s.farewellNames}`}>{names[0]} &amp; {names[1]}</h2>
        <button type="button" data-adj="footer-button" className={s.button} onClick={() => setLit(!lit)} aria-pressed={lit}>{lit ? "Dim the lamps" : <Wording k="footer-button">Light the palace for them</Wording>}</button>
        <p className="mt-3 min-h-[1.5em]" aria-live="polite">{lit && "The palace is glowing because of you."}</p>
      </div>
    </footer>
  );
}

export default function RajwadaTemplate({ wedding, guest, skipEnvelope = false }: TemplateProps) {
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
    ...Object.fromEntries(["tile", "fringe", "banner-top", "banner-mid", "banner-bottom", "rod-top", "rod-mid", "rod-bottom", "dark-m", "dark-d", "lit-m", "lit-d"].map((n) => [`--${n}`, `url(${art(n)})`])),
    "--len": Math.max(first.name.length, second.name.length, 5), "--both": first.name.length + second.name.length + 3, // long names set smaller
  } as React.CSSProperties;
  const rise = (delay: number) => ({ initial: { opacity: 0, y: 14 }, animate: showIntro ? {} : { opacity: 1, y: 0 }, transition: { duration: 1.1, delay } });

  return (
    <div className={`${display.variable} ${body.variable}`} style={vars}>
      {wedding.assets.audio_url && <audio ref={audioRef} src={cldVideo(wedding.assets.audio_url)} loop muted={isMuted} />}
      <AnimatePresence>
        {showIntro && (
          <FilmIntro key="intro" name="rajwada-intro" label={`Open the invitation from ${first.name} and ${second.name}`} audioRef={audioRef}
            introVideo={wedding.assets.intro_video} introBg={wedding.assets.intro_bg} onOpen={() => setShowIntro(false)}>
            <span className={s.prompt}>
              <span className={s.plaque}>
                <span>{guest?.name ? `${guest.name}, you are invited by` : "You are invited by"}</span>
                <span className={s.plaqueNames}>{first.name} &amp; {second.name}</span>
              </span>
              <span className={s.tap}>Enter the palace</span>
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
              <motion.p {...rise(0.3)} data-adj="hero-intro"><Wording k="hero-intro">Together with their families</Wording></motion.p>
              <motion.h1 data-adj="hero-names" className={`${s.display} ${s.heroNames}`} {...rise(0.7)}>
                <span>{first.name}</span> <span>&amp; {second.name}</span>
              </motion.h1>
              {main?.date_display && <motion.p data-adj="hero-date" data-item={main.event_id} {...rise(1.1)}><DateText text={main.date_display} /></motion.p>}
            </div>
            <motion.div className={s.heroFoot} {...rise(1.5)}>
              {guest?.name && <p data-adj="hero-guest" className={s.heroGuest}><span data-adj="hero-guest-line" className="inline-block"><Wording k="hero-guest-line">An invitation for</Wording></span> <strong>{guest.name}</strong></p>}
              <a href="#invitation" className={s.scrollCue} aria-label="Read the invitation">
                <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M5 9l7 7 7-7" /></svg>
              </a>
            </motion.div>
          </section>

          <section id="invitation" className={s.invite}>
            <div className={s.fringe} aria-hidden />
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
            <div data-adj="invite-art" className={s.elephants} aria-hidden>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              {[0, 1].map((i) => <img key={i} src={art("elephant")} alt="" width={820} height={560} loading="lazy" />)}
            </div>
          </section>

          <div className={s.story}><StorySection wedding={wedding} variant="rajwada" /></div>

          <section id="events" className={s.events}>
            <AmbientBackground transparent currentTheme={ambient.theme} customParticleUrl={cldImagePreset(ambient.particleUrl, "particle") || undefined} />
            <div className={s.eventsInner}>
              <h2 data-adj="events-heading" className={`${s.display} ${s.heading}`}><Wording k="events-heading">The celebrations</Wording></h2>
              {events.length === 0 && <p className="mt-8 text-center">Event details will be shared soon.</p>}
              <div className={s.list}>
                {events.map((event, i) => (
                  <BannerEvent key={event.event_id} event={event} flip={i % 2 === 1} seats={wedding.show_seat_counts !== false ? getGuestEventSeats(event, guest) : undefined} />
                ))}
              </div>
              {main && <Countdown event={main} createdAt={wedding.created_at} />}
            </div>
          </section>

          <RsvpSection wedding={wedding} guest={guest} variant="rajwada" />
          <Farewell names={[first.name, second.name]} logo={logo} />
        </div>
      </div>
    </div>
  );
}
