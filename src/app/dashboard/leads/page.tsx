"use client";

import { useEffect, useState } from "react";
import { collection, deleteDoc, doc, getDocs, limit, orderBy, query, Timestamp } from "firebase/firestore";
import { MessageCircle, BellRing, Trash2 } from "lucide-react";
import { db } from "@/lib/firebase";
import { useCustomer } from "@/contexts/CustomerContext";

/**
 * Leads captured by the static prospect scrapbook (landing /invite/):
 *  - action "whatsapp": they left their WhatsApp number
 *  - action "remind":   they tapped "Remind me tomorrow"
 */
interface Lead {
  id: string;
  name: string;
  action: "whatsapp" | "remind";
  whatsapp?: string;
  code?: string;
  created_at?: Timestamp;
}

// shortcut: a bare 10-digit number is assumed to be Indian (+91); ask for country code if you sell abroad.
const waLink = (num: string, name: string) => {
  const digits = num.replace(/\D/g, "");
  const full = digits.length === 10 ? "91" + digits : digits;
  const text = `Hi ${name}! 💛 This is Yours Truly, thank you for opening your scrapbook invite. Shall we start on your wedding invite?`;
  return `https://wa.me/${full}?text=${encodeURIComponent(text)}`;
};

export default function LeadsPage() {
  const { isAdmin, roleLoading } = useCustomer();
  const [leads, setLeads] = useState<Lead[] | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!isAdmin) return;
    getDocs(query(collection(db, "leads"), orderBy("created_at", "desc"), limit(300)))
      .then((snap) => setLeads(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Lead, "id">) }))))
      .catch((e) => {
        console.error(e);
        setError("Couldn't load leads. Did you publish the new Firestore rules?");
      });
  }, [isAdmin]);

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
    <div className="p-4 lg:p-6 max-w-3xl mx-auto space-y-5">
      <div>
        <h1 className="font-display text-2xl text-[hsl(25,30%,12%)]">Leads</h1>
        <p className="font-sans text-sm text-muted-foreground mt-0.5">
          Prospects who left their WhatsApp number or asked for a reminder in the scrapbook invite.
        </p>
      </div>

      {error && <p className="font-sans text-sm text-red-600">{error}</p>}

      {leads?.length === 0 && (
        <p className="font-sans text-sm text-muted-foreground text-center py-16">No leads yet. Send some scrapbooks! 💌</p>
      )}

      <ul className="space-y-2">
        {leads?.map((l) => (
          <li key={l.id} className="flex items-center gap-3 rounded-xl border border-[#E8E0D8] bg-white p-3.5">
            <div
              className="h-9 w-9 shrink-0 rounded-full flex items-center justify-center"
              style={{ background: l.action === "whatsapp" ? "#25d36622" : "hsl(43,75%,50%,.15)" }}
            >
              {l.action === "whatsapp" ? <MessageCircle className="h-4 w-4 text-[#128c4b]" /> : <BellRing className="h-4 w-4 text-[hsl(43,75%,38%)]" />}
            </div>
            <div className="min-w-0 flex-1">
              <p className="font-sans text-sm font-semibold text-[hsl(25,30%,12%)] truncate">{l.name}</p>
              <p className="font-sans text-xs text-muted-foreground">
                {l.action === "whatsapp" ? `WhatsApp: ${l.whatsapp}` : "Tapped “Remind me tomorrow”, DM them tomorrow"}
                {l.code && ` · code ${l.code}`}
                {l.created_at && ` · ${l.created_at.toDate().toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })}`}
              </p>
            </div>
            {l.whatsapp && (
              <a
                href={waLink(l.whatsapp, l.name)}
                target="_blank"
                rel="noopener noreferrer"
                className="font-sans text-xs font-semibold px-3 py-2 rounded-lg text-white shrink-0"
                style={{ background: "#25d366" }}
              >
                Message
              </a>
            )}
            <button onClick={() => remove(l.id)} aria-label={`Delete lead ${l.name}`} className="p-2 rounded-lg text-muted-foreground hover:bg-[#FEF2F2] hover:text-red-600">
              <Trash2 className="h-4 w-4" />
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
