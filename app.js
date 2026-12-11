(() => {
  "use strict";

  const storageKey = "fusen-board:v1";
  const colors = { yellow: "黄", pink: "ピンク", blue: "水色", green: "緑", purple: "紫" };
  const board = document.querySelector("#board");
  const canvas = document.querySelector("#canvas");
  const add = document.querySelector("#add");
  const swatches = document.querySelectorAll("#palette [data-color]");
  const empty = document.querySelector("#empty");
  const count = document.querySelector("#count");
  const status = document.querySelector("#save-status");
  const hint = document.querySelector("#placement-hint");
  const cards = new Map();
  let selected = null;
  let color = "yellow";
  let placing = false;
  let drag = null;
  let unreadable = false;

  function showStatus(message, state) {
    if (status.textContent !== message) status.textContent = message;
    status.dataset.state = state;
  }

  function decode(raw) {
    if (raw === null) return [];
    const data = JSON.parse(raw);
    const ids = new Set();
    if (!Array.isArray(data)) throw new Error("Invalid board");
    for (const note of data) {
      if (!note || typeof note.id !== "string" || ids.has(note.id) ||
          typeof note.text !== "string" || !Object.hasOwn(colors, note.color) ||
          ![note.x, note.y, note.z].every(Number.isSafeInteger)) {
        throw new Error("Invalid note");
      }
      ids.add(note.id);
    }
    return data;
  }

  let lastRaw = null;
  let notes = [];
  try {
    lastRaw = localStorage.getItem(storageKey);
    notes = decode(lastRaw);
  } catch (error) {
    // Preserve unreadable JSON so that an edit cannot overwrite its contents.
    unreadable = error.name !== "SecurityError";
    showStatus(unreadable ? "保存した付箋を読み込めませんでした" : "このブラウザに保存できませんでした", "error");
  }

  function byId(items) {
    return new Map(items.map(note => [note.id, note]));
  }

  function mergeStorage(raw) {
    if (raw === lastRaw) return;
    const incoming = byId(decode(raw));
    const previous = byId(unreadable ? [] : decode(lastRaw));
    const local = byId(notes);
    // Replay only our unsaved fields onto the latest board from other tabs.
    for (const note of notes) {
      const before = previous.get(note.id);
      if (!before) {
        incoming.set(note.id, note);
      } else if (incoming.has(note.id)) {
        for (const field of ["text", "color", "x", "y", "z"]) {
          if (note[field] !== before[field]) incoming.get(note.id)[field] = note[field];
        }
      }
    }
    for (const id of previous.keys()) {
      if (!local.has(id)) incoming.delete(id);
    }
    for (const [id, card] of cards) {
      if (!incoming.has(id)) {
        if (selected?.id === id) selected = null;
        if (drag?.note.id === id) drag = null;
        cards.delete(id);
        card.remove();
      }
    }
    notes = Array.from(incoming.values(), next => {
      const current = local.get(next.id);
      if (!current) {
        renderNote(next);
        return next;
      }
      const card = cards.get(current.id);
      if (drag?.note === current && (current.x !== next.x || current.y !== next.y)) {
        card.classList.remove("is-dragging");
        drag = null;
      }
      Object.assign(current, next);
      if (drag?.note !== current) position(card, current.x, current.y);
      const editor = card.querySelector(".note-text");
      if (editor.value !== current.text) editor.value = current.text;
      card.style.zIndex = current.z;
      applyColor(card, current);
      return current;
    });
    lastRaw = raw;
    unreadable = false;
    updateTools();
  }

  function save() {
    if (unreadable) {
      showStatus("このブラウザに保存できませんでした", "error");
      return;
    }
    try {
      mergeStorage(localStorage.getItem(storageKey));
      const raw = JSON.stringify(notes);
      localStorage.setItem(storageKey, raw);
      lastRaw = raw;
      showStatus("このブラウザに自動保存", "saved");
    } catch {
      showStatus("このブラウザに保存できませんでした", "error");
    }
  }

  function updateTools() {
    empty.hidden = placing || notes.length > 0;
    hint.hidden = !placing;
    add.setAttribute("aria-pressed", String(placing));
    board.classList.toggle("is-placing", placing);
    count.textContent = `付箋 ${notes.length}枚`;
    for (const button of swatches) {
      button.setAttribute("aria-pressed", String(button.dataset.color === color));
    }
  }

  function select(note) {
    if (selected !== note) {
      if (selected) {
        const previous = cards.get(selected.id);
        setNotePalette(previous, false);
        previous.classList.remove("is-selected");
      }
      selected = note;
    }
    if (note) {
      const card = cards.get(note.id);
      card.classList.add("is-selected");
      const top = highestLayer();
      if (note.z < top) {
        note.z = top + 1;
        card.style.zIndex = note.z;
        save();
      }
    }
    updateTools();
  }

  function highestLayer() {
    return notes.reduce((top, note) => Math.max(top, note.z), 0);
  }

  function applyColor(card, note) {
    card.dataset.color = note.color;
    card.setAttribute("aria-label", `${colors[note.color]}の付箋`);
    for (const button of card.querySelectorAll(".note-palette button")) {
      button.setAttribute("aria-pressed", String(button.dataset.color === note.color));
    }
  }

  function setNotePalette(card, open) {
    card.querySelector(".note-palette").hidden = !open;
    card.querySelector(".note-color").setAttribute("aria-expanded", String(open));
  }

  function position(card, x, y) {
    card.style.left = `${x}px`;
    card.style.top = `${y}px`;
  }

  function boundedPosition(card, x, y) {
    return {
      x: Math.max(0, Math.min(Math.round(x), canvas.clientWidth - card.offsetWidth)),
      y: Math.max(0, Math.min(Math.round(y), canvas.clientHeight - card.offsetHeight))
    };
  }

  function deleteNote(note) {
    if (selected === note) selected = null;
    cards.get(note.id).remove();
    cards.delete(note.id);
    notes = notes.filter(item => item.id !== note.id);
    save();
    updateTools();
    board.focus({ preventScroll: true });
  }

  function makeButton(className, label) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = className;
    button.setAttribute("aria-label", label);
    button.title = label;
    return button;
  }

  function renderNote(note) {
    const card = document.createElement("article");
    card.className = "note";
    card.dataset.id = note.id;
    card.style.zIndex = note.z;
    applyColor(card, note);
    position(card, note.x, note.y);

    const grip = makeButton("note-grip", "付箋を移動（ドラッグまたは矢印キー）");
    const recolor = makeButton("note-color", "この付箋の色を変更");
    recolor.setAttribute("aria-expanded", "false");
    const remove = makeButton("note-delete", "付箋を削除");
    const editor = document.createElement("textarea");
    editor.className = "note-text";
    editor.setAttribute("aria-label", "付箋の本文");
    editor.placeholder = "メモを入力…";
    editor.value = note.text;

    const palette = document.createElement("div");
    palette.className = "note-palette";
    palette.setAttribute("role", "group");
    palette.setAttribute("aria-label", "この付箋の色");
    palette.hidden = true;
    for (const [value, label] of Object.entries(colors)) {
      const button = makeButton("note-swatch", label);
      button.dataset.color = value;
      button.setAttribute("aria-pressed", String(note.color === value));
      button.append(document.createElement("i"));
      button.addEventListener("click", () => {
        note.color = value;
        applyColor(card, note);
        setNotePalette(card, false);
        save();
        editor.focus({ preventScroll: true });
      });
      palette.append(button);
    }
    recolor.addEventListener("click", () => {
      setNotePalette(card, palette.hidden);
      if (!palette.hidden) palette.querySelector('[aria-pressed="true"]').focus({ preventScroll: true });
    });
    editor.addEventListener("focus", () => setNotePalette(card, false));
    editor.addEventListener("input", () => {
      note.text = editor.value;
      save();
    });
    card.addEventListener("focusin", () => { if (!placing) select(note); });
    card.addEventListener("pointerdown", () => { if (!placing) select(note); });
    remove.addEventListener("click", () => deleteNote(note));
    grip.addEventListener("pointerdown", event => {
      if (placing || drag || !event.isPrimary || event.button !== 0) return;
      event.preventDefault();
      grip.focus({ preventScroll: true });
      const rect = canvas.getBoundingClientRect();
      drag = { note, card, pointerId: event.pointerId,
        offsetX: event.clientX - rect.left - note.x,
        offsetY: event.clientY - rect.top - note.y };
      grip.setPointerCapture(event.pointerId);
      card.classList.add("is-dragging");
    });
    grip.addEventListener("keydown", event => {
      const directions = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
      const direction = directions[event.key];
      if (!direction || placing) return;
      event.preventDefault();
      const step = event.shiftKey ? 40 : 8;
      Object.assign(note, boundedPosition(card, note.x + direction[0] * step, note.y + direction[1] * step));
      position(card, note.x, note.y);
      save();
    });

    card.append(grip, recolor, remove, palette, editor);
    cards.set(note.id, card);
    canvas.append(card);
    return editor;
  }

  function setPlacing(active) {
    placing = active;
    select(null);
    (active ? board : add).focus({ preventScroll: true });
  }

  function placeNote(x, y) {
    const id = crypto.randomUUID?.() ?? Array.from(crypto.getRandomValues(new Uint32Array(4)),
      part => part.toString(16).padStart(8, "0")).join("");
    const note = { id, text: "", color, x: 0, y: 0, z: highestLayer() + 1 };
    notes.push(note);
    const editor = renderNote(note);
    const card = cards.get(note.id);
    Object.assign(note, boundedPosition(card, x, y));
    position(card, note.x, note.y);
    placing = false;
    select(note);
    save();
    editor.focus({ preventScroll: true });
  }

  function moveDrag(event) {
    const rect = canvas.getBoundingClientRect();
    const point = boundedPosition(drag.card, event.clientX - rect.left - drag.offsetX,
      event.clientY - rect.top - drag.offsetY);
    position(drag.card, point.x, point.y);
    return point;
  }

  canvas.addEventListener("pointermove", event => {
    if (drag?.pointerId === event.pointerId) moveDrag(event);
  });
  canvas.addEventListener("pointerup", event => {
    if (drag?.pointerId !== event.pointerId) return;
    Object.assign(drag.note, moveDrag(event));
    drag.card.classList.remove("is-dragging");
    drag = null;
    save();
  });
  canvas.addEventListener("lostpointercapture", event => {
    if (drag?.pointerId !== event.pointerId) return;
    position(drag.card, drag.note.x, drag.note.y);
    drag.card.classList.remove("is-dragging");
    drag = null;
  });

  add.addEventListener("click", () => setPlacing(!placing));
  document.querySelector("#cancel").addEventListener("click", () => setPlacing(false));
  for (const button of swatches) {
    button.addEventListener("click", () => {
      color = button.dataset.color;
      updateTools();
      if (placing) board.focus({ preventScroll: true });
    });
  }

  canvas.addEventListener("click", event => {
    if (placing) {
      event.stopPropagation();
      const rect = canvas.getBoundingClientRect();
      placeNote(event.clientX - rect.left, event.clientY - rect.top);
    } else if (event.target === canvas) {
      select(null);
    }
  }, true);

  document.addEventListener("keydown", event => {
    if (event.isComposing || event.keyCode === 229) return;
    if (event.key === "Escape" && placing) {
      event.preventDefault();
      setPlacing(false);
    } else if (event.key === "Escape" && selected) {
      const card = cards.get(selected.id);
      if (!card.querySelector(".note-palette").hidden) {
        setNotePalette(card, false);
        card.querySelector(".note-color").focus({ preventScroll: true });
        return;
      }
      select(null);
      board.focus({ preventScroll: true });
    } else if (placing && event.key === "Enter" && event.target === board) {
      event.preventDefault();
      placeNote(board.scrollLeft + Math.max(0, board.clientWidth / 2 - 90),
        board.scrollTop + Math.max(0, board.clientHeight / 2 - 90));
    } else if (["Delete", "Backspace"].includes(event.key) && selected &&
        (event.target === board || event.target.classList.contains("note-grip"))) {
      event.preventDefault();
      deleteNote(selected);
    }
  });

  window.addEventListener("storage", event => {
    if (event.key !== storageKey && event.key !== null) return;
    try {
      mergeStorage(localStorage.getItem(storageKey));
    } catch {
      showStatus("保存した付箋を読み込めませんでした", "error");
    }
  });

  for (const note of notes) renderNote(note);
  updateTools();
})();
