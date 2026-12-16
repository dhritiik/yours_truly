import { oneLine } from "@/lib/utils";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import WeddingPage from "../WeddingPage";
import { getWeddingData } from "@/lib/getWeddingData";
import { coupleOrder } from "@/lib/coupleOrder";

/**
 * Personalized invite route: /{slug}/{guest_slug}
 * e.g. /saloni-jay/priya-aunty
 *
 * Thin wrapper around the generic /{slug} route — reuses the same cached
 * getWeddingData(slug) (shared unstable_cache entry, no extra Firestore
 * reads) and just forwards the `guest` path segment down as `guestSlug`,
 * which WeddingPage resolves via a direct getDoc() keyed by guest_slug.
 *
 * Legacy form: only opens for guests that have no link_key (secret) yet.
 * Current links are /{slug}/{secret}/{guest_slug} — see ./[name]/page.tsx.
 */
export const revalidate = 300;

interface PageProps {
  params: Promise<{ slug: string; guest: string }>;
}

export default async function SlugGuestPage({ params }: PageProps) {
  const { slug, guest } = await params;
  const wedding = await getWeddingData(slug);

  if (!wedding) {
    notFound();
  }

  // Past the wedding end date the guest docs are gone — send every personal
  // link to the permanent page, which asks for a name instead.
  if (wedding.expired) redirect(`/${slug}`);

  return (
    <Suspense
      fallback={
        <div className="fixed inset-0 bg-[#FDFBF7] flex items-center justify-center">
          <div
            className="w-12 h-12 rounded-full border-4 animate-spin"
            style={{ borderColor: "hsl(43,75%,50%)", borderTopColor: "transparent" }}
          />
        </div>
      }
    >
      <WeddingPage wedding={wedding} guestSlug={guest} />
    </Suspense>
  );
}

export async function generateMetadata({ params }: PageProps) {
  const { slug } = await params;
  const wedding = await getWeddingData(slug);

  if (!wedding) {
    return { title: "Invitation Not Found" };
  }

  const { first, second } = coupleOrder(wedding.couple);
  return {
    title: `${oneLine(first.name)} & ${oneLine(second.name)} – You're Invited!`,
    description: `Join us in celebrating the ${wedding.occasion_label || "wedding"} of ${oneLine(first.name)} and ${oneLine(second.name)}. View the full invitation and RSVP.`,
  };
}
