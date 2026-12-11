export const colors = ["yellow", "pink", "blue", "green", "purple"] as const;
export type Color = typeof colors[number];
export type NoteData = { id: string; text: string; color: Color; x: number; y: number; z: number };
type Change = (notes: NoteData[]) => NoteData[];
const key = "fusen-board:v1";
const saved = "このブラウザに自動保存";
const failed = "このブラウザに保存できませんでした";

function read(): NoteData[] {
  const data: unknown = JSON.parse(localStorage.getItem(key) ?? "[]");
  const ids = new Set<string>();
  if (!Array.isArray(data) || !data.every(n => {
    if (!n || typeof n.id !== "string" || ids.has(n.id) || typeof n.text !== "string" ||
        !colors.includes(n.color) || ![n.x, n.y, n.z].every(Number.isSafeInteger)) return false;
    ids.add(n.id);
    return true;
  })) throw new Error("Invalid saved board");
  return data;
}

let snapshot = { notes: [] as NoteData[], status: saved };
let pending: Change[] = [];
const listeners = new Set<() => void>();
function notify(notes: NoteData[], status: string) {
  snapshot = { notes, status };
  listeners.forEach(fn => fn());
}
function refresh() {
  try { notify(pending.reduce((notes, change) => change(notes), read()), pending.length ? failed : saved); }
  catch { notify(snapshot.notes, "保存した付箋を読み込めませんでした"); }
}
refresh();
window.addEventListener("storage", e => { if (e.key === key || e.key === null) refresh(); });
export const getBoard = () => snapshot;
export function subscribe(fn: () => void) { listeners.add(fn); return () => { listeners.delete(fn); }; }

export function changeBoard(change: Change) {
  pending.push(change);
  try {
    const notes = pending.reduce((current, operation) => operation(current), read());
    localStorage.setItem(key, JSON.stringify(notes));
    pending = [];
    notify(notes, saved);
  } catch { notify(change(snapshot.notes), failed); }
}
export function patchNote(id: string, patch: Partial<Omit<NoteData,"id">>) {
  changeBoard(notes => notes.map(n => n.id === id ? {...n, ...patch} : n));
}
