import { currentTemplateId } from "@/lib/legacyTemplateId";
import { doc, getDoc, Timestamp } from "firebase/firestore";
import { unstable_cache } from "next/cache";

import { db } from "@/lib/firebase";
import { WeddingData } from "@/lib/types";

/** Sample couple and venue for each painted template's demo invite. */
const PAINTED_DEMOS: Record<string, { template_id: WeddingData["template_id"]; bride: string; groom: string; venue: string; ambient?: "none" }> = {
  "lotus-lake-demo": { template_id: "Pushkar_v1", bride: "Ishani", groom: "Vivaan", venue: "Amrit Lake Palace, Pichola Road, Udaipur" },
  "rose-court-demo": { template_id: "Dilruba_v1", bride: "Naina", groom: "Kabir", venue: "Gulab Bagh Haveli, Civil Lines, Jaipur" },
  "zardozi-demo": { template_id: "Zardozi_v1", bride: "Meher", groom: "Arjun", venue: "Resham Mahal Gardens, Ring Road, Surat" },
  "haveli-gate-demo": { template_id: "Attalika_v1", bride: "Anaya", groom: "Veer", venue: "Chitra Haveli, Old City, Jodhpur" },
  "mor-pankh-demo": { template_id: "Mor_v1", bride: "Radhika", groom: "Madhav", venue: "Kadamba Gardens, Parikrama Marg, Vrindavan" },
  "rajwada-demo": { template_id: "Rajwada_v1", bride: "Padmini", groom: "Ranvijay", venue: "Gulab Mahal Palace, Amer Road, Jaipur" },
  "royal-baraat-demo": { template_id: "Rajbari_v1", bride: "Suhana", groom: "Aditya", venue: "Suryagarh Palace, Lake Road, Udaipur" },
  "eternity-demo": { template_id: "Eternity_v1", bride: "Myra", groom: "Ahaan", venue: "The Glasshouse, Worli Sea Face, Mumbai", ambient: "none" },
};

/** Sample invite for the painted templates: every optional block switched on. */
function paintedDemo(slug: string): WeddingData {
  const { template_id, bride, groom, venue, ambient = "petals" } = PAINTED_DEMOS[slug];
  const event = (event_id: string, event_name: string, date_display: string, time_display: string, description: string, more = {}) => ({
    event_id, event_name, date_display, time_display, description,
    timestamp: new Date().toISOString(), location_details: venue, maps_url: "https://maps.google.com", ...more,
  });
  return {
    wedding_id: slug,
    slug,
    template_id,
    couple: {
      bride,
      groom,
      bride_parents: "Mr. Harish & Mrs. Leela Rathore",
      groom_parents: "Mr. Dev & Mrs. Anjali Bhandari",
      blessing_families: ["The Rathore Family", "The Bhandari Family"],
      signoff_names: ["Aarav", "Tara", "Rohan"],
      love_names: ["Kiara, Vihaan, Anvi"],
    },
    assets: { hero_image: "", logo_image: "" },
    religious_header: "॥ श्री गणेशाय नमः ॥",
    occasion_label: "wedding ceremony",
    rsvp_enabled: true,
    story_enabled: true,
    story_cards: [
      { id: "s1", date: "June 2021", title: "The first hello", image_url: "", description: "A delayed train, one empty seat and a shared umbrella." },
      { id: "s2", date: "December 2023", title: "The question", image_url: "", description: "Asked at sunrise, answered before the sentence was finished." },
    ],
    events: [
      event("e1", "Mehendi", "Friday, 12th February", "4:00 PM", "A celebration of colours, joy and the beautiful bond between friends and family", {
        ambient_effect: ambient,
        dress_code: { enabled: true, label: "Dress code", theme: "Greens and florals", shades: ["#5f8a5a", "#a9c48f", "#f0c95c"], note: "Comfortable sleeves for your mehendi" },
      }),
      event("e2", "Haldi", "Saturday, 13th February", "10:00 AM", "The day blossoms into shades of sunshine, laughter and memories"),
      event("e3", "Dinner and Dancing", "Saturday, 13th February", "7:30 PM", "An evening of celebration, joy and togetherness", { event_group: "Sangeet", parking_note: "Valet parking at the east gate" }),
      event("e4", "Wedding", "Sunday, 14th February", "6:30 PM", "Two hands are joined, two hearts are united and two families are bound together"),
      event("e5", "Reception", "Monday, 15th February", "7:30 PM", "A grand celebration honouring love, togetherness and new beginnings\n(Followed by dinner)"),
    ],
    created_at: new Date().toISOString(),
  };
}

/**
 * Fetch the public wedding document from Firestore.
 *
 * Shared between src/app/[slug]/page.tsx (generic invite) and
 * src/app/[slug]/[guest]/page.tsx (personalized invite) so both route
 * variants share the same unstable_cache entry per slug — one Firestore
 * read serves every guest's page render within the revalidation window,
 * regardless of which of the two routes they land on.
 *
 * Security: owner_uid is STRIPPED from the object returned to the template.
 * It stays in Firestore (required for ownership rules) but is never embedded
 * in the HTML/JS bundle served to guests (security §4.2).
 */
export const getWeddingData = unstable_cache(
  async (slug: string): Promise<WeddingData | null> => {
    // ── Demo mock data ─────────────────────────────────────────────────────
    if (slug === "saloni-jay-demo") {
      return {
        wedding_id: "demo_1",
        slug: "saloni-jay-demo",
        template_id: "Epistle_v1",
        couple: {
          bride: "Saloni",
          groom: "Jay",
          bride_parents: "Mr. Ramesh & Mrs. Sunita Sharma",
          groom_parents: "Mr. Anil & Mrs. Kavita Patel",
          blessing_families: ["The Sharma Family", "The Patel Family"],
          signoff_names: ["Aarav", "Riya", "Rohan"],
        },
        assets: {
          hero_image: "https://res.cloudinary.com/demo/image/upload/v1312461204/sample.jpg",
          logo_image: "https://n7kwk6h7z8gkdqba.public.blob.vercel-storage.com/logo-saloni-jay.png",
          intro_video: "https://n7kwk6h7z8gkdqba.public.blob.vercel-storage.com/intro.mp4",
        },
        events: [
          {
            event_id: "e1",
            event_name: "Mandap Muhurat",
            timestamp: "2025-03-08T09:00:00Z",
            time_display: "9:00 AM",
            date_display: "Sunday, 8th March",
            location_details: "The Taj Mahal Palace, Mumbai",
            maps_url: "https://maps.google.com",
            description: "Seeking the blessings of Lord Ganesha.",
          },
          {
            event_id: "e2",
            event_name: "Bhakti Sandhya",
            timestamp: "2025-03-08T18:00:00Z",
            time_display: "6:00 PM",
            date_display: "Sunday, 8th March",
            location_details: "The Taj Mahal Palace, Mumbai",
            maps_url: "https://maps.google.com",
            description: "An evening of devotional songs.",
          },
          {
            event_id: "e3",
            event_name: "Wedding",
            timestamp: "2025-03-10T16:00:00Z",
            time_display: "4:00 PM",
            date_display: "Tuesday, 10th March",
            location_details: "The Taj Mahal Palace, Mumbai",
            maps_url: "https://maps.google.com",
            description: "The sacred union.",
          },
        ],
        created_at: new Date().toISOString(),
      };
    } else if (slug === "priya-rahul-demo") {
      return {
        wedding_id: "demo_2",
        slug: "priya-rahul-demo",
        template_id: "WeddingElegant_v2",
        couple: { bride: "Priya", groom: "Rahul" },
        assets: { hero_image: "https://res.cloudinary.com/demo/image/upload/v1312461204/sample.jpg", logo_image: "" },
        events: [
          { event_id: "e1", event_name: "Mandap", timestamp: "2025-04-10T10:00:00Z", time_display: "10:00 AM", date_display: "10th April", location_details: "St. Regis, Mumbai", maps_url: "https://maps.google.com", description: "Mandap Muhurat" },
          { event_id: "e2", event_name: "Sangeet", timestamp: "2025-04-11T19:00:00Z", time_display: "7:00 PM", date_display: "11th April", location_details: "St. Regis, Mumbai", maps_url: "https://maps.google.com", description: "Dance and celebration" },
        ],
        created_at: new Date().toISOString(),
      };
    } else if (slug === "ayesha-vikram-demo") {
      return {
        wedding_id: "demo_3",
        slug: "ayesha-vikram-demo",
        template_id: "Anniversary_v3",
        occasion_label: "50th Anniversary Celebration",
        couple: { bride: "Ayesha", groom: "Vikram" },
        assets: { hero_image: "https://res.cloudinary.com/demo/image/upload/v1312461204/sample.jpg", logo_image: "" },
        events: [
          { event_id: "e1", event_name: "Gala Dinner", timestamp: "2025-05-20T20:00:00Z", time_display: "8:00 PM", date_display: "20th May", location_details: "Taj Lands End, Mumbai", maps_url: "https://maps.google.com", description: "Celebrating 50 years of togetherness" },
        ],
        created_at: new Date().toISOString(),
      };
    }
    if (Object.hasOwn(PAINTED_DEMOS, slug)) return paintedDemo(slug);
    // ── End demo mock data ─────────────────────────────────────────────────

    try {
      // Direct document read — O(1), no index needed.
      // Wedding document is keyed by slug: weddings/{slug}
      type Stored = WeddingData & { expire_at?: Timestamp };
      let snap = await getDoc(doc(db, "weddings", slug));
      let data = snap.data() as Stored | undefined;

      // Live doc is past its end date, or the admin deleted it (Insights page):
      // serve the permanent copy from wedding_archives/{slug} instead.
      const expired = !data || (!!data.expire_at && data.expire_at.toMillis() <= Date.now());
      if (expired) {
        snap = await getDoc(doc(db, "wedding_archives", slug));
        data = snap.data() as Stored | undefined;
      }
      if (!data) return null;

      // Strip owner_uid before passing to the template component.
      // It stays in Firestore for ownership rule validation, but must NOT
      // be embedded in the HTML/JS bundle served to guests (security §4.2).
      // expire_at is a Timestamp class instance, which can't cross the
      // server -> client component boundary (or the JSON cache) either.
      // eslint-disable-next-line @typescript-eslint/no-unused-vars
      const { owner_uid, expire_at, ...publicData } = data;
      return currentTemplateId(expired ? { ...publicData, expired: true } : publicData);
    } catch (error) {
      console.error("Error fetching wedding data:", error);
      return null;
    }
  },
  // Cache key: per-slug so each wedding has its own cache entry
  ["wedding-data"],
  {
    // Match the page revalidation period
    revalidate: 300,
    // Publish purges this tag (refreshInvites in src/app/actions.ts)
    tags: ["wedding-data"],
  }
);
