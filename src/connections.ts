import "./connections.css";

type Point = { x: number; y: number };
type End = { note: string } | { edge: string; t?: number };
type Edge = { id: string; from: End; to: End };
type Segment = { a: Point; b: Point };
type Controls = {
  canvas: HTMLElement;
  button: HTMLButtonElement;
  remove: HTMLButtonElement;
  status: HTMLElement;
};

const key = "fusen-board:connections:v1";
const ns = "http://www.w3.org/2000/svg";
const same = (a: End, b: End) =>
  "note" in a && "note" in b ? a.note === b.note :
  "edge" in a && "edge" in b && a.edge === b.edge && Math.abs((a.t ?? 0.5) - (b.t ?? 0.5)) < 0.01;

function validEnd(value: unknown): value is End {
  return !!value && typeof value === "object" && (
    ("note" in value && typeof value.note === "string") ||
    ("edge" in value && typeof value.edge === "string" &&
      (!("t" in value) || (typeof value.t === "number" && value.t >= 0 && value.t <= 1)))
  );
}

function readEdges(): Edge[] {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(key) || "[]");
    if (!Array.isArray(value)) return [];
    return value.filter(e => e && typeof e.id === "string" && validEnd(e.from) && validEnd(e.to));
  } catch {
    return [];
  }
}

export function attachConnections({canvas, button, remove, status}: Controls) {
  const overlay = document.createElementNS(ns, "svg");
  overlay.classList.add("connections-layer");
  overlay.setAttribute("aria-label", "付箋の接続線");
  canvas.prepend(overlay);
  let edges = readEdges();
  let baseline = new Set(edges.map(edge => edge.id));
  const segments = new Map<string, Segment>();
  let enabled = false;
  let first: End | null = null;
  let selected: string | null = null;
  let previousIds = new Set<string>();
  let frame = 0;
  let storageFailed = false;

  function sync() {
    const stored = readEdges();
    const local = new Set(edges.map(edge => edge.id));
    const merged = new Map(stored.filter(edge => !baseline.has(edge.id) || local.has(edge.id))
      .map(edge => [edge.id, edge]));
    for (const edge of edges) if (!baseline.has(edge.id)) merged.set(edge.id, edge);
    // A branch cannot outlive its parent, including when another tab removes it.
    const kept = new Set<string>();
    edges = Array.from(merged.values()).filter(edge => {
      if ([edge.from, edge.to].some(end => "edge" in end && !kept.has(end.edge))) return false;
      kept.add(edge.id);
      return true;
    });
    baseline = new Set(stored.map(edge => edge.id));
  }

  function save() {
    try {
      sync();
      localStorage.setItem(key, JSON.stringify(edges));
      baseline = new Set(edges.map(edge => edge.id));
      storageFailed = false;
    } catch {
      storageFailed = true;
    }
  }

  function prune(drop: Set<string>, lostNotes: Set<string>) {
    // Branches always point to older lines, so one pass removes every descendant.
    const remaining = edges.filter(edge => {
      const lost = [edge.from, edge.to].some(end =>
        "note" in end ? lostNotes.has(end.note) : drop.has(end.edge));
      if (lost) drop.add(edge.id);
      return !drop.has(edge.id);
    });
    if (remaining.length !== edges.length) {
      edges = remaining;
      if (selected && drop.has(selected)) selected = null;
      if (first && ("edge" in first ? drop.has(first.edge) : lostNotes.has(first.note))) first = null;
      save();
    }
  }

  function refresh() {
    const notes = new Map<string, HTMLElement>();
    canvas.querySelectorAll<HTMLElement>(".note[data-id]").forEach(note => {
      notes.set(note.dataset.id!, note);
    });
    const lost = new Set(Array.from(previousIds).filter(id => !notes.has(id)));
    if (lost.size) prune(new Set(), lost);
    previousIds = new Set(notes.keys());
    if (first && "note" in first && !notes.has(first.note)) first = null;
    if (selected && !edges.some(edge => edge.id === selected)) selected = null;

    segments.clear();
    const target = (end: End): Point | null => {
      if ("note" in end) {
        const el = notes.get(end.note);
        return el ? {x: el.offsetLeft + el.offsetWidth / 2, y: el.offsetTop + el.offsetHeight / 2} : null;
      }
      const line = segments.get(end.edge);
      const t = end.t ?? 0.5;
      return line ? {x: line.a.x + t * (line.b.x-line.a.x), y: line.a.y + t * (line.b.y-line.a.y)} : null;
    };
    const outline = (end: End, center: Point, toward: Point) => {
      if (!("note" in end)) return center;
      const el = notes.get(end.note)!;
      const dx = toward.x - center.x, dy = toward.y - center.y;
      const ratio = Math.max(Math.abs(dx) / (el.offsetWidth / 2), Math.abs(dy) / (el.offsetHeight / 2));
      if (!ratio) return center;
      return {x: center.x + dx / ratio, y: center.y + dy / ratio};
    };

    const fragment = document.createDocumentFragment();
    for (const edge of edges) {
      const from = target(edge.from), to = target(edge.to);
      if (!from || !to) continue;
      const a = outline(edge.from, from, to), b = outline(edge.to, to, from);
      segments.set(edge.id, {a,b});
      const group = document.createElementNS(ns, "g");
      group.dataset.edgeId = edge.id;
      group.classList.toggle("is-selected", edge.id === selected);
      group.classList.toggle("is-source", !!first && "edge" in first && first.edge === edge.id);
      for (const className of ["connection-hit", "connection-stroke"]) {
        const line = document.createElementNS(ns, "line");
        line.classList.add(className);
        line.setAttribute("x1", String(a.x));
        line.setAttribute("y1", String(a.y));
        line.setAttribute("x2", String(b.x));
        line.setAttribute("y2", String(b.y));
        group.append(line);
      }
      for (const [end, point] of [[edge.from, a], [edge.to, b]] as const) {
        if ("edge" in end) {
          const dot = document.createElementNS(ns, "circle");
          dot.setAttribute("cx", String(point.x));
          dot.setAttribute("cy", String(point.y));
          dot.setAttribute("r", "4");
          group.append(dot);
        }
      }
      fragment.append(group);
    }
    overlay.replaceChildren(fragment);
    notes.forEach((note, id) => note.classList.toggle("is-connection-source",
      !!first && "note" in first && first.note === id));
    canvas.classList.toggle("is-connecting", enabled);
    button.setAttribute("aria-pressed", String(enabled));
    remove.hidden = !selected;
    remove.disabled = !selected;
    status.textContent = storageFailed ? "接続線をこのブラウザに保存できませんでした" :
      enabled ? (first ? "接続先の付箋または線をクリック" : "始点の付箋または線をクリック") :
      selected ? "接続線を選択中" : "";
    status.hidden = !status.textContent;
  }

  function toggle() {
    enabled = !enabled;
    first = null;
    selected = null;
    refresh();
  }
  function deleteSelected() {
    if (selected) prune(new Set([selected]), new Set());
    refresh();
  }
  function start(event: Event) {
    if (enabled || (event.target instanceof Element && event.target.closest("[data-edge-id]"))) {
      event.stopImmediatePropagation();
      event.preventDefault();
    }
  }
  function click(event: MouseEvent) {
    if (!(event.target instanceof Element)) return;
    const edgeId = event.target.closest<SVGElement>("[data-edge-id]")?.dataset.edgeId;
    if (!enabled && !edgeId) {
      if (selected) { selected = null; refresh(); }
      return;
    }
    event.stopImmediatePropagation();
    event.preventDefault();
    if (!enabled) {
      selected = edgeId || null;
    } else {
      const note = event.target.closest<HTMLElement>(".note[data-id]")?.dataset.id;
      let end: End | null = note ? {note} : null;
      if (edgeId) {
        const line = segments.get(edgeId);
        if (!line) return;
        const rect = canvas.getBoundingClientRect();
        const dx = line.b.x - line.a.x, dy = line.b.y - line.a.y;
        const projection = ((event.clientX - rect.left - line.a.x) * dx +
          (event.clientY - rect.top - line.a.y) * dy) / (dx * dx + dy * dy || 1);
        end = {edge: edgeId, t: Math.max(0, Math.min(1, projection))};
      }
      if (!end) return;
      if (!first) first = end;
      else if (!same(first, end)) {
        const destination = end;
        if (!edges.some(e => (same(e.from, first!) && same(e.to,destination)) || (same(e.to, first!) && same(e.from,destination)))) {
          const id = crypto.randomUUID?.() ?? Array.from(crypto.getRandomValues(new Uint32Array(4))).join("-");
          edges.push({id, from:first, to:end});
          save();
        }
        first = null;
      }
    }
    refresh();
  }
  function keydown(event: KeyboardEvent) {
    if (event.isComposing) return;
    if (event.key === "Escape" && (enabled || selected)) {
      enabled = false; selected = null; first = null;
      refresh();
    }
  }
  function storage(event: StorageEvent) {
    if (event.key !== key && event.key !== null) return;
    sync();
    refresh();
  }

  const observer = new MutationObserver(records => {
    if (records.every(record => overlay.contains(record.target))) return;
    if (!frame) frame = requestAnimationFrame(() => { frame = 0; refresh(); });
  });
  observer.observe(canvas, {childList:true, subtree:true, attributes:true, attributeFilter:["style", "data-id"]});
  button.addEventListener("click", toggle);
  remove.addEventListener("click", deleteSelected);
  canvas.addEventListener("pointerdown", start, true);
  canvas.addEventListener("click", click, true);
  document.addEventListener("keydown", keydown);
  window.addEventListener("storage", storage);
  // React may still be mounting its notes. Trust both mounted and stored IDs
  // when a tab was closed immediately after deleting a note.
  try {
    const stored = JSON.parse(localStorage.getItem("fusen-board:v1") || "[]");
    if (Array.isArray(stored)) {
      const alive = new Set(stored.map(note => note.id));
      canvas.querySelectorAll<HTMLElement>(".note[data-id]").forEach(note => alive.add(note.dataset.id));
      const missing = new Set<string>();
      for (const edge of edges) for (const end of [edge.from, edge.to]) {
        if ("note" in end && !alive.has(end.note)) missing.add(end.note);
      }
      if (missing.size) prune(new Set(), missing);
    }
  } catch { /* The notes module reports unreadable saved data. */ }
  refresh();
  return {
    active: () => enabled,
    refresh,
    dispose() {
      observer.disconnect();
      cancelAnimationFrame(frame);
      button.removeEventListener("click", toggle);
      remove.removeEventListener("click", deleteSelected);
      canvas.removeEventListener("pointerdown", start, true);
      canvas.removeEventListener("click", click, true);
      document.removeEventListener("keydown", keydown);
      window.removeEventListener("storage", storage);
      overlay.remove();
      canvas.classList.remove("is-connecting");
      canvas.querySelectorAll(".is-connection-source").forEach(note => note.classList.remove("is-connection-source"));
    }
  };
}
