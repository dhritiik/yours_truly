"use client";
import { currentTemplateId } from "@/lib/legacyTemplateId";

import { oneLine } from "@/lib/utils";
import { useState, useEffect, useCallback, useRef } from "react";
import { doc, getDoc, setDoc, runTransaction, type DocumentSnapshot } from "firebase/firestore";
import { changedFields } from "@/lib/changedFields";
import { publishGuestList, expiryStamp, guestsSyncMark } from "@/lib/guestService";
import { endOfDay } from "@/lib/expiry";
import { saveReportChanges, countGuests } from "@/lib/reportService";
import { db } from "@/lib/firebase";
import { WeddingData, WeddingEvent, CustomTextSection } from "@/lib/types";
import { upsertUserProfile } from "@/lib/userService";
import { getAuth } from "firebase/auth";
import { getDefaultDescriptionForEvent, getDefaultAmbientEffectForEvent, DEFAULT_THEME_TEXTS } from "@/lib/defaults";
import { withBasePath } from "@/lib/basePath";

// While typing: a "-" or "_" at the end stays, or it could never be typed. Publish trims it.
const typedSlug = (value: string) =>
  value
    .toLowerCase()
    .replace(/[^a-z0-9_-]/g, "-")
    .replace(/--+/g, "-")
    .replace(/^[-_]+/, "");
const sanitizeSlug = (value: string) => typedSlug(value.trim()).replace(/[-_]+$/, "");

// Default draft state for a brand-new customer record
function createDefaultWedding(customerId: string): WeddingData {
  return {
    wedding_id: customerId,
    slug: "",
    template_id: "Epistle_v1",
    couple: {
      bride: "",
      groom: "",
      bride_parents: "",
      groom_parents: "",
      blessing_families: ["The Bride's Family", "The Groom's Family"],
      signoff_names: [],
      story_text: "",
    },
    assets: {
      hero_image: withBasePath("/hero-background.webp"),
      logo_image: withBasePath("/logo_sj.webp"),
      // audio_url left unset — background music is opt-in via the dashboard.
    },
    events: [
      {
        event_id: "e1",
        event_name: "Wedding Ceremony",
        timestamp: new Date().toISOString(),
        time_display: "6:00 PM",
        date_display: "Saturday, 1st November",
        location_details: "Your Venue Name, City",
        maps_url: "https://maps.google.com",
        description: "The sacred union of two families.",
        ambient_effect: "rice_roses",
        isDescriptionCustomized: false,
      },
    ],
    religious_header: "॥ श्री गणेशाय नमः ॥",
    religious_header_style: {
      fontSize: "text-2xl",
      color: "text-gold",
    },
    occasion_label: "wedding ceremony",
    theme_texts: {
      blessing_intro: { ...DEFAULT_THEME_TEXTS.blessing_intro },
      main_invite: { ...DEFAULT_THEME_TEXTS.main_invite },
      closing_message: {
        text: "As they embark on their journey of love and togetherness, your presence will make their special day even more memorable.",
        fontFamily: "font-body",
        fontSize: "text-2xl",
        color: "text-black",
        isItalic: true,
      }
    },
    created_at: new Date().toISOString(),
  };
}

export function useInvitationStore(customerId: string | null) {
  const [wedding, setWedding] = useState<WeddingData | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  // Dirty-flag: stores the JSON of the last data successfully written to Firestore.
  // The debounced save is skipped entirely if data hasn't changed — eliminates
  // wasted writes from rapid edits that are immediately reverted.
  const lastSavedRef = useRef<string | null>(null);

  // Load from Firestore on mount, and upsert the user profile
  useEffect(() => {
    if (!customerId) { setLoading(false); return; }

    // Upsert user profile in the users/ collection
    const auth = getAuth();
    if (auth.currentUser) {
      upsertUserProfile(auth.currentUser).catch(console.error);
    }

    const docRef = doc(db, "customers", customerId, "invitation", "draft");
    getDoc(docRef).then((snap) => {
      if (snap.exists()) {
        const data = currentTemplateId(snap.data() as WeddingData);
        setWedding(data);
        lastSavedRef.current = JSON.stringify(data); // track initial load as "saved"
      } else {
        const defaultData = createDefaultWedding(customerId);
        setWedding(defaultData);
        setDoc(docRef, defaultData);
        lastSavedRef.current = JSON.stringify(defaultData);
      }
    }).catch(console.error).finally(() => setLoading(false));
  }, [customerId]);

  // The edit waiting for the debounce timer — written early by flushSave.
  const pendingRef = useRef<WeddingData | null>(null);

  // Write the pending edit now. Dirty-flag check: skip the write if nothing
  // changed since the last save (e.g. typing then deleting text).
  const flushSave = useCallback(async () => {
    if (saveTimerRef.current) { clearTimeout(saveTimerRef.current); saveTimerRef.current = null; }
    const data = pendingRef.current;
    pendingRef.current = null;
    if (!data || !customerId) return;
    const serialised = JSON.stringify(data);
    if (serialised === lastSavedRef.current) return;

    setSaving(true);
    try {
      await setDoc(doc(db, "customers", customerId, "invitation", "draft"), data);
      lastSavedRef.current = serialised;
    } catch (e) {
      console.error("Save failed", e);
    } finally {
      setSaving(false);
    }
  }, [customerId]);

  // Never drop an edit still waiting for the timer: save it when the tab is
  // hidden/closed, on unmount, or before another customer takes over.
  useEffect(() => {
    const onHide = () => { if (document.visibilityState === "hidden") flushSave(); };
    document.addEventListener("visibilitychange", onHide);
    return () => {
      document.removeEventListener("visibilitychange", onHide);
      flushSave();
    };
  }, [flushSave]);

  // Debounced save: one Firestore write per pause in editing, not per keystroke.
  const saveToFirestore = useCallback((data: WeddingData) => {
    if (!customerId) return;
    pendingRef.current = data;
    if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    saveTimerRef.current = setTimeout(flushSave, 4000);
  }, [customerId, flushSave]);

  // Update helper for nested couple fields — accepts string or string[] for array fields
  const updateCouple = useCallback((field: keyof WeddingData["couple"], value: string | string[]) => {
    setWedding((prev) => {
      if (!prev) return prev;
      const next = { ...prev, couple: { ...prev.couple, [field]: value } };
      saveToFirestore(next);
      return next;
    });
  }, [saveToFirestore]);

  const updateTemplate = useCallback((templateId: WeddingData["template_id"]) => {
    setWedding((prev) => {
      if (!prev) return prev;
      
      let newHero = withBasePath("/hero-background.webp");
      let newLogo = withBasePath("/logo_sj.webp");
      
      if (templateId === "Anniversary_v3") {
        newHero = withBasePath("/hero-anni.webp");
        newLogo = withBasePath("/logo-anni.webp");
      } else if (templateId === "WeddingElegant_v2") {
        newHero = withBasePath("/hero-wedding2.webp");
        newLogo = withBasePath("/logo-wedding2.webp");
      } else if (templateId === "Noor_v1") {
        newHero = withBasePath("/wedding-new-inv-fr-card-m-v01.webp");
        newLogo = withBasePath("/wedding-new-Menu_background.webp");
      } else if (templateId === "Pushkar_v1") {
        newHero = withBasePath("/lotus-lake-hero-m.webp");
        newLogo = withBasePath("/lotus-lake-crest.webp");
      } else if (templateId === "Dilruba_v1") {
        newHero = withBasePath("/rose-court-hero-m.webp");
        newLogo = withBasePath("/rose-court-crest.webp");
      } else if (templateId === "Zardozi_v1") {
        newHero = withBasePath("/zardozi-hero-m.webp");
        newLogo = withBasePath("/zardozi-crest.webp");
      } else if (templateId === "Attalika_v1") {
        newHero = withBasePath("/haveli-gate-hero-m.webp");
        newLogo = withBasePath("/haveli-gate-crest.webp");
      } else if (templateId === "Mor_v1") {
        newHero = withBasePath("/mor-pankh-hero-m.webp");
        newLogo = withBasePath("/mor-pankh-crest.webp");
      } else if (templateId === "Rajwada_v1") {
        newHero = withBasePath("/rajwada-hero-m.webp");
        newLogo = withBasePath("/rajwada-crest.webp");
      } else if (templateId === "Rajbari_v1") {
        newHero = withBasePath("/royal-baraat-hero-m.webp");
        newLogo = withBasePath("/royal-baraat-crest.webp");
      } else if (templateId === "Eternity_v1") {
        newHero = withBasePath("/eternity-hero-m.webp");
        newLogo = withBasePath("/eternity-crest.webp");
      }

      const next: WeddingData = { 
        ...prev, 
        template_id: templateId,
        assets: {
          ...prev.assets,
          hero_image: newHero,
          logo_image: newLogo,
        }
      };
      saveToFirestore(next);
      return next;
    });
  }, [saveToFirestore]);

  const updateField = useCallback(<K extends keyof WeddingData>(field: K, value: WeddingData[K]) => {
    setWedding((prev) => {
      if (!prev) return prev;
      const normalizedValue =
        field === "slug" && typeof value === "string"
          ? (typedSlug(value) as WeddingData[K])
          : value;
      const next = { ...prev, [field]: normalizedValue };
      saveToFirestore(next);
      return next;
    });
  }, [saveToFirestore]);

  // Whole-draft replace, for "Fill from Excel" (see src/lib/invitationSheet.ts).
  const replaceWedding = useCallback((next: WeddingData) => {
    setWedding(next);
    saveToFirestore(next);
  }, [saveToFirestore]);

  const addEvent = useCallback(() => {
    setWedding((prev) => {
      if (!prev) return prev;
      const newEvent: WeddingEvent = {
        event_id: `e_${Date.now()}`,
        event_name: "New Event",
        timestamp: new Date().toISOString(),
        time_display: "7:00 PM",
        date_display: "",
        location_details: "",
        maps_url: "",
        description: "",
      };
      const next = { ...prev, events: [...prev.events, newEvent] };
      saveToFirestore(next);
      return next;
    });
  }, [saveToFirestore]);

  const updateEvent = useCallback((eventId: string, field: keyof WeddingEvent, value: WeddingEvent[keyof WeddingEvent]) => {
    setWedding((prev) => {
      if (!prev) return prev;
      const next = {
        ...prev,
        events: prev.events.map((e) =>
          e.event_id === eventId ? { ...e, [field]: value } : e
        ),
      };
      saveToFirestore(next);
      return next;
    });
  }, [saveToFirestore]);

  const removeEvent = useCallback((eventId: string) => {
    setWedding((prev) => {
      if (!prev) return prev;
      const next = { ...prev, events: prev.events.filter((e) => e.event_id !== eventId) };
      saveToFirestore(next);
      return next;
    });
  }, [saveToFirestore]);

  const updateThemeText = useCallback((sectionKey: string, updates: Partial<CustomTextSection>) => {
    setWedding((prev) => {
      if (!prev) return prev;
      
      const currentSection = prev.theme_texts?.[sectionKey] || {
        text: "", fontFamily: "font-body", fontSize: "text-xl", color: "text-black", isItalic: false
      };
      
      const next = {
        ...prev,
        theme_texts: {
          ...prev.theme_texts,
          [sectionKey]: { ...currentSection, ...updates }
        }
      };
      saveToFirestore(next);
      return next;
    });
  }, [saveToFirestore]);

  const moveEvent = useCallback((eventId: string, direction: "up" | "down") => {
    setWedding((prev) => {
      if (!prev) return prev;
      const idx = prev.events.findIndex((e) => e.event_id === eventId);
      if (idx < 0) return prev;
      if (direction === "up" && idx === 0) return prev;
      if (direction === "down" && idx === prev.events.length - 1) return prev;

      const newEvents = [...prev.events];
      const targetIdx = direction === "up" ? idx - 1 : idx + 1;
      
      const temp = newEvents[idx];
      newEvents[idx] = newEvents[targetIdx];
      newEvents[targetIdx] = temp;

      const next = { ...prev, events: newEvents };
      saveToFirestore(next);
      return next;
    });
  }, [saveToFirestore]);

  /**
   * publishInvitation — brings the public `weddings/{slug}` doc, its archive, the guest
   * list and the report in line with the draft, writing only what differs from what is live.
   * Returns { success, error }; `changed` is false when everything was already live.
   */
  const publishInvitation = useCallback(async (): Promise<{ success: boolean; error?: string; slug?: string; changed?: boolean }> => {
    if (!customerId || !wedding) return { success: false, error: "Not authenticated" };
    if (!wedding.slug?.trim()) return { success: false, error: "Please set an invitation slug (URL path) before publishing." };
    // A save still waiting on the timer would later overwrite the draft without published_at.
    await flushSave();

    try {
      const normalizedSlug = sanitizeSlug(wedding.slug);
      if (!normalizedSlug) {
        return { success: false, error: "Please enter a valid slug using letters, numbers, hyphens or underscores." };
      }
      // /report/{token} is the shared report page and /preview-frame the editor's preview — a wedding there would be unreachable.
      if (normalizedSlug === "report" || normalizedSlug === "preview-frame") {
        return { success: false, error: `"${normalizedSlug}" is reserved. Please choose another slug.` };
      }

      const expireAt = endOfDay(wedding.end_date);
      if (wedding.end_date?.trim() && !expireAt) {
        return { success: false, error: "Wedding end date must be a real date in DD/MM/YYYY format." };
      }
      // A past end date would publish links that are already dead — refuse,
      // it's almost certainly a typo.
      if (expireAt && expireAt.getTime() < Date.now()) {
        return { success: false, error: "Wedding end date is in the past. Set a future date before publishing." };
      }

      const publicRef = doc(db, "weddings", normalizedSlug);
      const archiveRef = doc(db, "wedding_archives", normalizedSlug);
      const draftRef = doc(db, "customers", customerId, "invitation", "draft");
      const customerRef = doc(db, "customers", customerId);
      const syncMark = guestsSyncMark(normalizedSlug, wedding.end_date);

      // Compare with what is live and write only the fields that differ. One
      // transaction: the docs are read from the server (never the browser cache)
      // and all saved or none. It may run more than once, so no side effects in it.
      const result = await runTransaction(db, async (tx) => {
        const [publicSnap, archiveSnap, customerSnap] = await Promise.all([tx.get(publicRef), tx.get(archiveRef), tx.get(customerRef)]);

        // Slug collision guard: do not allow publishing over another customer's
        // live invitation — or over their permanent archive, which outlives it.
        // Blocks if a DIFFERENT customer owns this slug, OR the wedding_id changed.
        for (const snap of [publicSnap, archiveSnap]) {
          const existing = snap.data() as Partial<WeddingData> | undefined;
          if (existing && (existing.owner_uid !== customerId || existing.wedding_id !== wedding.wedding_id)) return null;
        }

        let wrote = false;
        const save = (snap: DocumentSnapshot, changes: Record<string, unknown>) => {
          if (Object.keys(changes).length === 0) return;
          wrote = true;
          if (snap.exists()) tx.update(snap.ref, changes);
          else tx.set(snap.ref, changes);
        };

        // owner_uid stores the customer_id (see the collision guard above).
        // The publish date moves only along with a real change, so it is compared as equal.
        const now = new Date().toISOString();
        const saveInvite = (snap: DocumentSnapshot, extra: object) => {
          const live = snap.data();
          const changes = changedFields(live, { ...wedding, slug: normalizedSlug, owner_uid: customerId, published_at: live?.published_at, ...extra });
          save(snap, Object.keys(changes).length ? { ...changes, published_at: now } : changes);
        };
        // Permanent copy served once the live docs expire or the admin deletes
        // them: no expire_at, no guests, and RSVP off (no guest to RSVP as).
        saveInvite(archiveSnap, { rsvp_enabled: false });
        saveInvite(publicSnap, expiryStamp(wedding.end_date));
        const publishedAt: string = wrote ? now : publicSnap.data()?.published_at ?? now;

        // The draft carries published_at too, so the UI knows it's live.
        if (wedding.published_at !== publishedAt || wedding.slug !== normalizedSlug) {
          tx.set(draftRef, { published_at: publishedAt, slug: normalizedSlug }, { merge: true });
        }

        // The live guest docs depend only on the slug, the end date and the guest
        // list, and guest changes go live on their own. So if nothing moved since
        // the last full sync, skip it (2 reads per guest).
        const customer = customerSnap.data();
        const syncGuests = customer?.guests_synced !== syncMark;
        save(customerSnap, changedFields(customer, {
          ...customer,
          invitation_slug: normalizedSlug,
          end_date: wedding.end_date?.trim() ?? "",
          // A republish after "Delete data" makes the customer live again.
          deletion: undefined,
          // Unset until the sync below is done: if it fails halfway, the next Publish repeats it.
          ...(syncGuests && { guests_synced: "" }),
        }));

        return { publishedAt, syncGuests, wrote };
      });
      if (!result) return { success: false, error: "This URL slug is already in use. Please choose another slug." };

      // Update local state
      setWedding((prev) => prev ? { ...prev, published_at: result.publishedAt, slug: normalizedSlug } : prev);

      // Sync private guest list to public weddings/{slug}/guests/ collection
      const guests = result.syncGuests && await publishGuestList(customerId, normalizedSlug, wedding.end_date);

      // (Re)create the consolidated report. Counted from scratch when the guests
      // were just synced; otherwise its counters stay as they are.
      const reportChanged = await saveReportChanges(normalizedSlug, {
        customer_id: customerId,
        created_by: getAuth().currentUser?.uid ?? "",
        bride_name: oneLine(wedding.couple.bride),
        groom_name: oneLine(wedding.couple.groom),
        end_date: wedding.end_date?.trim() ?? "",
        expires_at: expireAt?.toISOString() ?? "",
        // Names are kept here so the report still labels events after
        // "Delete data" removes the invitation.
        event_list: wedding.events.map((e) => ({
          event_id: e.event_id,
          name: e.event_group?.trim() && e.event_group.trim() !== e.event_name.trim()
            ? `${e.event_group.trim()} · ${e.event_name}`
            : e.event_name,
        })),
        final: false,
        ...(guests && countGuests(guests)),
      });
      if (guests) await setDoc(customerRef, { guests_synced: syncMark }, { merge: true });

      return { success: true, slug: normalizedSlug, changed: result.wrote || !!guests || reportChanged };
    } catch (e) {
      console.error("Publish failed", e);
      return { success: false, error: "Failed to publish. Please try again." };
    }
  }, [customerId, wedding, flushSave]);

  // Update event ambient effect
  const updateEventAmbientEffect = useCallback((eventId: string, effect: 'petals' | 'lights' | 'rice_roses' | 'stars' | 'none') => {
    setWedding((prev) => {
      if (!prev) return prev;
      const next = {
        ...prev,
        events: prev.events.map((e) =>
          e.event_id === eventId ? { ...e, ambient_effect: effect } : e
        ),
      };
      saveToFirestore(next);
      return next;
    });
  }, [saveToFirestore]);

  // Revert theme text to defaults
  const revertThemeTextToDefaults = useCallback((sectionKey: string) => {
    setWedding((prev) => {
      if (!prev) return prev;
      const defaults = { ...DEFAULT_THEME_TEXTS };
      const defaultSection = (defaults as any)[sectionKey];
      if (!defaultSection) return prev;
      
      const next = {
        ...prev,
        theme_texts: {
          ...prev.theme_texts,
          [sectionKey]: { ...defaultSection, isCustomized: false }
        }
      };
      saveToFirestore(next);
      return next;
    });
  }, [saveToFirestore]);

  // Revert event description to default
  const revertEventDescriptionToDefault = useCallback((eventId: string) => {
    setWedding((prev) => {
      if (!prev) return prev;
      const event = prev.events.find((e) => e.event_id === eventId);
      if (!event) return prev;
      
      const defaultDescription = getDefaultDescriptionForEvent(event.event_name);
      const next = {
        ...prev,
        events: prev.events.map((e) =>
          e.event_id === eventId 
            ? { ...e, description: defaultDescription, isDescriptionCustomized: false }
            : e
        ),
      };
      saveToFirestore(next);
      return next;
    });
  }, [saveToFirestore]);

  return { 
    wedding, 
    loading, 
    saving, 
    updateCouple, 
    updateTemplate, 
    updateField, 
    replaceWedding,
    addEvent, 
    updateEvent, 
    removeEvent, 
    updateThemeText, 
    moveEvent, 
    publishInvitation,
    updateEventAmbientEffect,
    revertThemeTextToDefaults,
    revertEventDescriptionToDefault,
  };
}
