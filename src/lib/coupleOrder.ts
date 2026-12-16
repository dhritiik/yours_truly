import type { WeddingData } from "./types";

const SIDES = ["bride", "groom"] as const;

/** The couple and their families in the order chosen in the dashboard. `usual`: the template's own order when none was chosen. */
export function coupleOrder(couple: WeddingData["couple"], usual: "bride" | "groom" = "bride") {
  const sides = SIDES.map((side) => ({
    side,
    name: couple[side] ?? "",
    parents: couple[`${side}_parents`],
    childOf: side === "bride" ? "Daughter of" : "Son of",
  }));
  const families = (couple.blessing_families ?? []).map((name, i) => ({ name, adj: SIDES[i] && `${SIDES[i]}-family` }));
  if ((couple.first ?? usual) === "groom") {
    sides.reverse();
    families.unshift(...families.splice(0, 2).reverse());
  }
  return { first: sides[0], second: sides[1], families };
}
