"use client";

import { useEffect, useRef, useState } from "react";
import { collection, deleteDoc, doc, getDocs, limit, orderBy, query, startAfter, Timestamp, type DocumentSnapshot } from "firebase/firestore";
import { ChevronLeft, ChevronRight, Trash2 } from "lucide-react";
import { db } from "@/lib/firebase";
import { useCustomer } from "@/contexts/CustomerContext";

/**
 * Leads captured by the static prospect scrapbook (landing /invite/).
 * One doc per prospect; each action they take stamps its own field.
 */
interface Lead {
  id: string;
  name: string;
  whatsapp?: string;
  code?: string;
  created_at?: Timestamp;
  updated_at?: Timestamp;
  dm_at?: Timestamp;        // tapped "DM us" on Instagram
  remind_at?: Timestamp;    // tapped "Remind me tomorrow"
  whatsapp_at?: Timestamp;  // left their WhatsApp number
}

const PAGE_SIZE = 50;
const pageBtn = "flex items-center gap-1 font-sans text-xs px-3 py-2 rounded-xl border border-[#E8E0D8] text-muted-foreground hover:bg-[#F5EFE6] transition-colors disabled:opacity-50 disabled:cursor-not-allowed";

const when = (t?: Timestamp) =>
  t?.toDate().toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }) ?? "";

// shortcut: a bare 10-digit number is assumed to be Indian (+91); ask for country code if you sell abroad.
const waLink = (num: string, name: string) => {
  const digits = num.replace(/\D/g, "");
  const full = digits.length === 10 ? "91" + digits : digits;
  const text = `Hi ${name}! 💛 This is Yours Truly, thank you for opening your scrapbook invite. Shall we start on your wedding invite?`;
  return `https://wa.me/${full}?text=${encodeURIComponent(text)}`;
};

const Badge = ({ children, color }: { children: React.ReactNode; color: string }) => (
  <span className="inline-flex items-center rounded-full px-2 py-0.5 font-sans text-[11px] font-medium" style={{ background: color + "1f", color }}>
    {children}
  </span>
);

export default function LeadsPage() {
  const { isAdmin, roleLoading } = useCustomer();
  // Every lead fetched so far, newest first. Pages are slices of it, so going back reads nothing.
  const [leads, setLeads] = useState<Lead[] | null>(null);
  const [page, setPage] = useState(0);
  const [lastDoc, setLastDoc] = useState<DocumentSnapshot | null>(null); // null: no more on the server
  const [loadingMore, setLoadingMore] = useState(false);
  const topRef = useRef<HTMLDivElement>(null);
  const [error, setError] = useState("");

  /** Fetch `count` leads after `after`. Asking for one more than a page shows tells us if there is a next page. */
  const fetchLeads = async (count: number, after?: DocumentSnapshot) => {
    const snap = await getDocs(query(
      collection(db, "leads"), orderBy("updated_at", "desc"), ...(after ? [startAfter(after)] : []), limit(count)
    ));
    setLastDoc(snap.size === count ? snap.docs[count - 1] : null);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Lead, "id">) }));
  };

  useEffect(() => {
    if (!isAdmin) return;
    fetchLeads(PAGE_SIZE + 1)
      .then(setLeads)
      .catch((e) => {
        console.error(e);
        setError("Couldn't load leads. Did you publish the new Firestore rules?");
      });
  }, [isAdmin]);

  const all = leads ?? [];
  // Deleting the last lead of the last page would leave it empty: show the one before.
  const current = Math.min(page, Math.max(0, Math.ceil(all.length / PAGE_SIZE) - 1));
  const shown = all.slice(current * PAGE_SIZE, (current + 1) * PAGE_SIZE);
  const hasNext = all.length > (current + 1) * PAGE_SIZE || !!lastDoc;

  const nextPage = async () => {
    const missing = (current + 2) * PAGE_SIZE + 1 - all.length;
    if (missing > 0 && lastDoc) {
      setLoadingMore(true);
      setError("");
      try {
        const more = await fetchLeads(missing, lastDoc);
        // A lead active since the first load can come back on a later page: keep one copy.
        setLeads((l) => [...(l ?? []), ...more.filter((m) => !l?.some((x) => x.id === m.id))]);
      } catch (e) {
        console.error(e);
        setError("Couldn't load more leads. Please try again.");
        return;
      } finally {
        setLoadingMore(false);
      }
    }
    setPage(current + 1);
    topRef.current?.scrollIntoView();
  };

  const remove = async (id: string) => {
    if (!confirm("Delete this lead?")) return;
    await deleteDoc(doc(db, "leads", id));
    setLeads((l) => l?.filter((x) => x.id !== id) ?? null);
  };

  if (roleLoading || (isAdmin && !leads && !error)) {
    return (
      <div className="flex items-center justify-center min-h-[60vh]">
        <div className="w-10 h-10 rounded-full border-4 animate-spin" style={{ borderColor: "hsl(43,75%,50%)", borderTopColor: "transparent" }} />
      </div>
    );
  }

  if (!isAdmin) {
    return <p className="p-6 text-center font-sans text-sm text-muted-foreground py-16">Only admins can see leads.</p>;
  }

  return (
    <div ref={topRef} className="p-4 lg:p-6 max-w-3xl mx-auto space-y-5">
      <div>
        <h1 className="font-display text-2xl text-[hsl(25,30%,12%)]">Leads</h1>
        <p className="font-sans text-sm text-muted-foreground mt-0.5">
          Prospects who tapped DM, asked for a reminder or left their WhatsApp in the scrapbook invite. Newest activity first.
        </p>
      </div>

      {error && <p className="font-sans text-sm text-red-600">{error}</p>}

      {leads?.length === 0 && (
        <p className="font-sans text-sm text-muted-foreground text-center py-16">No leads yet. Send some scrapbooks! 💌</p>
      )}

      <ul className="space-y-2">
        {shown.map((l) => (
          <li key={l.id} className="rounded-xl border border-[#E8E0D8] bg-white p-3.5">
            <div className="flex items-start gap-3">
              <div className="min-w-0 flex-1">
                <p className="font-sans text-sm font-semibold text-[hsl(25,30%,12%)] truncate">{l.name}</p>
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  {l.dm_at && <Badge color="#c13584">📩 Tapped DM · {when(l.dm_at)}</Badge>}
                  {l.whatsapp && <Badge color="#128c4b">💬 {l.whatsapp}</Badge>}
                  {l.remind_at && <Badge color="#a77a1c">⏰ Remind me · {when(l.remind_at)}</Badge>}
                  {l.code && <Badge color="#8a7f74">🎁 {l.code}</Badge>}
                </div>
                {l.dm_at && (
                  <p className="mt-1.5 font-sans text-[11px] text-muted-foreground">
                    Look in your Instagram inbox for a message mentioning “{l.name}”, that&apos;s their account.
                  </p>
                )}
                <p className="mt-1 font-sans text-[11px] text-muted-foreground">First seen {when(l.created_at)}</p>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                {l.whatsapp && (
                  <a
                    href={waLink(l.whatsapp, l.name)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="font-sans text-xs font-semibold px-3 py-2 rounded-lg text-white"
                    style={{ background: "#25d366" }}
                  >
                    Message
                  </a>
                )}
                <button onClick={() => remove(l.id)} aria-label={`Delete lead ${l.name}`} className="p-2 rounded-lg text-muted-foreground hover:bg-[#FEF2F2] hover:text-red-600">
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            </div>
          </li>
        ))}
      </ul>

      {(current > 0 || hasNext) && (
        <nav aria-label="Leads pages" className="flex items-center justify-center gap-3">
          <button onClick={() => setPage(current - 1)} disabled={current === 0 || loadingMore} className={pageBtn}>
            <ChevronLeft className="h-3.5 w-3.5" /> Previous
          </button>
          <span className="font-sans text-xs text-muted-foreground" aria-live="polite">{loadingMore ? "Loading…" : `Page ${current + 1}`}</span>
          <button onClick={nextPage} disabled={!hasNext || loadingMore} className={pageBtn}>
            Next <ChevronRight className="h-3.5 w-3.5" />
          </button>
        </nav>
      )}
    </div>
  );
}
