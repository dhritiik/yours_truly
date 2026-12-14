import { deleteField } from "firebase/firestore";

/** Same text for the same value, whatever order Firestore returns map keys in. */
const canonical = (value: unknown) =>
  JSON.stringify(value, (_key, v) =>
    v && typeof v === "object" && !Array.isArray(v) ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, v[k]])) : v
  );

/**
 * The top-level fields that turn the stored doc `live` into `next`; {} when it
 * already matches. A field missing from `next` becomes deleteField(), so write
 * the result with update(). With no `live` doc it is all of `next`, for set().
 */
export function changedFields(live: object | undefined, next: object): Record<string, unknown> {
  const before = { ...live } as Record<string, unknown>;
  const after = { ...next } as Record<string, unknown>;
  const changes: Record<string, unknown> = {};
  for (const key of Object.keys({ ...before, ...after })) {
    if (canonical(before[key]) !== canonical(after[key])) changes[key] = after[key] === undefined ? deleteField() : after[key];
  }
  return changes;
}
