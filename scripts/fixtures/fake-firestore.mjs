// In-memory stand-in for "firebase/firestore", for scripts/check-dashboard-reads.mjs.
// Covers only what src/lib and useInvitationStore call. `fake.reads` counts document reads, `fake.log` lists every write as [path, data].
export const store = new Map(); // "a/b/c/d" -> data
export const fake = { reads: 0, writes: 0, log: [], failOn: null, listeners: [] };

const join = (_db, ...segs) => segs.join("/");
export const doc = (...a) => ({ path: join(...a) });
export const collection = (...a) => ({ path: join(...a), where: [] });
export const where = (field, op, value) => ({ field, op, value });
export const orderBy = () => null;
export const limit = () => null;
export const query = (c, ...parts) => ({ ...c, where: parts.filter(Boolean) });
export const increment = (n) => ({ __inc: n });
export const deleteField = () => ({ __del: true });
export const serverTimestamp = () => "now";
export class Timestamp { constructor(d) { this.ms = d.getTime(); } static fromDate(d) { return new Timestamp(d); } }

const snapOf = (path) => ({ id: path.split("/").pop(), ref: { path }, exists: () => store.has(path), data: () => structuredClone(store.get(path)) });
const match = (c) => [...store.keys()]
  .filter((k) => k.startsWith(c.path + "/") && !k.slice(c.path.length + 1).includes("/"))
  .filter((k) => c.where.every((w) => { if (w.op !== "in") throw new Error("unsupported " + w.op); return w.value.includes(store.get(k)[w.field]); }));
export const getDoc = async (ref) => { fake.reads++; return snapOf(ref.path); };
export const getDocFromServer = getDoc;
export const getDocsFromServer = async (c) => { const docs = match(c).map(snapOf); fake.reads += Math.max(1, docs.length); return { docs, size: docs.length }; };
export const getDocs = () => { throw new Error("dashboard lists must use getDocsFromServer"); };
export const onSnapshot = (target, ...args) => { const l = { target, next: args.find((a) => typeof a === "function") }; fake.listeners.push(l); return () => {}; };

function apply(path, data, { merge = false, mergeFields, mustExist = false } = {}) {
  if (mustExist && !store.has(path)) throw new Error("not-found " + path);
  const next = merge || mergeFields || mustExist ? { ...store.get(path) } : {};
  for (const [k, v] of Object.entries(data)) {
    if (v === undefined) throw new Error(`Unsupported field value: undefined (${k} in ${path})`);
    if (mergeFields && !mergeFields.includes(k)) continue;
    if (v?.__del && !merge && !mergeFields && !mustExist) throw new Error("deleteField() needs update() or merge " + path);
    if (v?.__del) delete next[k];
    else if (v?.__inc !== undefined) {
      const [a, b] = k.split(".");
      if (b) next[a] = { ...next[a], [b]: (next[a]?.[b] ?? 0) + v.__inc }; else next[a] = (next[a] ?? 0) + v.__inc;
    } else next[k] = v;
  }
  return next;
}
export function writeBatch() {
  const ops = [];
  return {
    set: (r, d, o) => ops.push([r.path, d, o]),
    update: (r, d) => ops.push([r.path, d, { mustExist: true }]),
    delete: (r) => ops.push([r.path, null]),
    // All or nothing, like the real one.
    commit: async () => {
      if (ops.length > 500) throw new Error("batch too large");
      const before = new Map(store);
      try {
        for (const [p, d, o] of ops) {
          if (fake.failOn?.(p)) throw new Error("denied " + p);
          if (d === null) store.delete(p); else store.set(p, apply(p, d, o));
        }
      } catch (e) { store.clear(); before.forEach((v, k) => store.set(k, v)); throw e; }
      fake.writes += ops.length;
      fake.log.push(...ops);
    },
  };
}
// All reads first, then all writes or none.
export async function runTransaction(_db, fn) {
  const batch = writeBatch();
  let writing = false;
  const write = (op) => (...a) => { writing = true; batch[op](...a); };
  const out = await fn({
    get: (ref) => { if (writing) throw new Error("transaction read after write"); return getDoc(ref); },
    set: write("set"), update: write("update"), delete: write("delete"),
  });
  await batch.commit();
  return out;
}
const one = async (fn) => { const b = writeBatch(); fn(b); await b.commit(); };
export const setDoc = (r, d, o) => one((b) => b.set(r, d, o));
export const updateDoc = (r, d) => one((b) => b.update(r, d));
export const deleteDoc = (r) => one((b) => b.delete(r));
