"use client";

/**
 * The screen inside the dashboard's preview (PhonePreview loads it in an iframe). A real
 * viewport of its own means the template's breakpoints, vw and vh behave as on the device
 * shown. It reads nothing from Firestore: the dashboard posts the draft, and with `adjust`
 * on, this page posts back what was dragged or resized. Opened directly, it shows a spinner.
 */

import { useEffect, useState } from "react";
import dynamic from "next/dynamic";
import AdjustOverlay from "@/components/dashboard/AdjustOverlay";
import { WordingProvider } from "@/components/Wording";
import type { Selection } from "@/lib/invitationText";
import InvitationStyle from "@/components/InvitationStyle";
import { getAdjustment, setAdjustment } from "@/lib/layoutAdjust";
import type { Guest, LayoutAdjustment, LayoutDevice, WeddingData } from "@/lib/types";

// Lazy-load templates to avoid server-side issues
const SaloniJayTemplate = dynamic(() => import("@/templates/Epistle_v1"), { ssr: false });
const WeddingElegantTemplate = dynamic(() => import("@/templates/WeddingElegant_v2"), { ssr: false });
const AnniversaryTemplate = dynamic(() => import("@/templates/Anniversary_v3"), { ssr: false });
const RoyalInvitesTemplate = dynamic(() => import("@/templates/Noor_v1"), { ssr: false });
const LotusLakeTemplate = dynamic(() => import("@/templates/Pushkar_v1"), { ssr: false });
const RoseCourtTemplate = dynamic(() => import("@/templates/Dilruba_v1"), { ssr: false });
const ZardoziTemplate = dynamic(() => import("@/templates/Zardozi_v1"), { ssr: false });
const HaveliGateTemplate = dynamic(() => import("@/templates/Attalika_v1"), { ssr: false });
const MorPankhTemplate = dynamic(() => import("@/templates/Mor_v1"), { ssr: false });
const RajwadaTemplate = dynamic(() => import("@/templates/Rajwada_v1"), { ssr: false });
const RoyalBaraatTemplate = dynamic(() => import("@/templates/Rajbari_v1"), { ssr: false });
const EternityTemplate = dynamic(() => import("@/templates/Eternity_v1"), { ssr: false });

function TemplateRenderer({ wedding, guest, intro }: { wedding: WeddingData; guest?: Guest; intro: boolean }) {
  const props = { wedding, guest, skipEnvelope: !intro };
  switch (wedding.template_id) {
    case "WeddingElegant_v2": return <WeddingElegantTemplate {...props} />;
    case "Anniversary_v3": return <AnniversaryTemplate {...props} />;
    case "Noor_v1": return <RoyalInvitesTemplate {...props} />;
    case "Pushkar_v1": return <LotusLakeTemplate {...props} />;
    case "Dilruba_v1": return <RoseCourtTemplate {...props} />;
    case "Zardozi_v1": return <ZardoziTemplate {...props} />;
    case "Attalika_v1": return <HaveliGateTemplate {...props} />;
    case "Mor_v1": return <MorPankhTemplate {...props} />;
    case "Rajwada_v1": return <RajwadaTemplate {...props} />;
    case "Rajbari_v1": return <RoyalBaraatTemplate {...props} />;
    case "Eternity_v1": return <EternityTemplate {...props} />;
    default: return <SaloniJayTemplate {...props} />;
  }
}

/** Dashboard → frame. */
export interface PreviewMessage {
  type: "yt-preview";
  wedding: WeddingData;
  device: LayoutDevice;
  adjust: boolean;
  selected: string | null;
  /** 0 = the invitation; otherwise the opening screen, its nth showing (a new number shows it again). */
  intro: number;
}
/** Frame → dashboard. */
export type PreviewReply =
  | { type: "yt-ready" }
  | { type: "yt-select"; selection: Selection | null }
  | { type: "yt-adjust"; key: string; value: LayoutAdjustment };

const reply = (message: PreviewReply) => window.parent.postMessage(message, window.location.origin);

export default function PreviewFrame() {
  const [state, setState] = useState<PreviewMessage | null>(null);
  // The gesture in progress, shown here at once; the dashboard hears about it when it ends.
  const [live, setLive] = useState<{ key: string; value: LayoutAdjustment } | null>(null);

  useEffect(() => {
    const onMessage = (e: MessageEvent<PreviewMessage>) => {
      if (e.origin !== window.location.origin || e.source !== window.parent || e.data?.type !== "yt-preview") return;
      setState(e.data);
      setLive(null);
    };
    // The sample guest must never send an RSVP.
    const blockRsvp = (e: MouseEvent) => {
      if ((e.target as Element).closest?.("#rsvp")) { e.preventDefault(); e.stopPropagation(); }
    };
    window.addEventListener("message", onMessage);
    document.addEventListener("click", blockRsvp, true);
    reply({ type: "yt-ready" });
    return () => {
      window.removeEventListener("message", onMessage);
      document.removeEventListener("click", blockRsvp, true);
    };
  }, []);

  if (!state) {
    return (
      <div className="fixed inset-0 flex items-center justify-center bg-[#FDFBF7]">
        <div className="w-10 h-10 rounded-full border-4 animate-spin" style={{ borderColor: "hsl(43,75%,50%)", borderTopColor: "transparent" }} />
      </div>
    );
  }

  const { wedding, device, adjust, selected, intro } = state;
  const template = wedding.template_id;
  const layout = live ? setAdjustment(wedding.layout, template, device, live.key, live.value) : wedding.layout;
  // Sample guest, so the lines only a personal link shows can be placed too.
  const guest = {
    name: "Guest Name",
    rsvp_status: "Pending",
    event_seats: Object.fromEntries(wedding.events.map((e) => [e.event_id, 2])),
  } as unknown as Guest;

  return (
    <>
      <InvitationStyle wedding={{ ...wedding, layout }} />
      <WordingProvider value={wedding.wording}>
        {/* key: remount, so the opening screen shows again each time it is turned on. No guest there: the opening line the host can edit is the one a shared link shows. */}
        <TemplateRenderer key={intro} wedding={wedding} guest={intro ? undefined : guest} intro={intro > 0} />
      </WordingProvider>
      {adjust && (
        <AdjustOverlay
          selected={selected}
          valueOf={(key) => getAdjustment(layout, template, device, key)}
          onSelect={(selection) => reply({ type: "yt-select", selection })}
          onLive={(key, value) => setLive({ key, value })}
          onCommit={(key, value) => reply({ type: "yt-adjust", key, value })}
        />
      )}
    </>
  );
}
