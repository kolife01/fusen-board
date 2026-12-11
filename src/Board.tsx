import { useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";
import { Header, EmptyBoard } from "./BoardChrome";
import { Note } from "./Note";
import { Toolbar } from "./Toolbar";
import { attachConnections } from "./connections";
import { attachPlacement } from "./placement";
import { changeBoard, getBoard, patchNote, subscribe, type Color, type NoteData } from "./storage";

function topLayer(notes: NoteData[]) {
  return notes.reduce((max, note) => Math.max(max, note.z), 0);
}

export function Board() {
  const { notes, status } = useSyncExternalStore(subscribe, getBoard);
  const [color, setColor] = useState<Color>("yellow");
  const [selectedId, select] = useState<string | null>(null);
  const selected = notes.find(note => note.id === selectedId) ?? null;
  const canvas = useRef<HTMLDivElement>(null);
  const board = useRef<HTMLDivElement>(null);
  const newColor = useRef(color);
  const focusId = useRef<string | null>(null);
  const links = useRef<ReturnType<typeof attachConnections> | null>(null);

  useLayoutEffect(() => { newColor.current = color; }, [color]);
  useLayoutEffect(() => {
    const surface = canvas.current!;
    const viewport = board.current!;
    const connect = document.querySelector<HTMLButtonElement>("#connect")!;
    const module = attachConnections({
      canvas: surface, button: connect, remove: document.querySelector("#remove-line")!,
      status: document.querySelector("#line-status")!
    });
    links.current = module;
    const clearSelection = () => select(null);
    connect.addEventListener("click", clearSelection);
    const selectLine = (event: PointerEvent) => {
      if (event.target instanceof Element && event.target.closest("[data-edge-id]")) select(null);
    };
    viewport.addEventListener("pointerdown", selectLine, true);
    const detach = attachPlacement(viewport, surface, document.querySelector("#add")!, (x, y) => {
      const id = crypto.randomUUID?.() ?? Array.from(crypto.getRandomValues(new Uint32Array(4))).join("-");
      const note = { id, text: "", color: newColor.current,
        x: Math.round(Math.max(0, Math.min(x, surface.clientWidth - 180))),
        y: Math.round(Math.max(0, Math.min(y, surface.clientHeight - 180))) };
      focusId.current = id;
      select(id);
      changeBoard(items => [...items, { ...note, z: topLayer(items) + 1 }]);
    }, module.active);
    return () => {
      detach(); module.dispose(); connect.removeEventListener("click", clearSelection);
      viewport.removeEventListener("pointerdown", selectLine, true);
      links.current = null;
    };
  }, []);
  useLayoutEffect(() => {
    links.current?.refresh();
    if (focusId.current) {
      canvas.current?.querySelector<HTMLTextAreaElement>('[data-id="' + CSS.escape(focusId.current) + '"] textarea')?.focus({preventScroll:true});
      focusId.current = null;
    }
  }, [notes]);

  function selectNote(note: NoteData) {
    if (links.current?.active()) return;
    select(note.id);
    const highest = topLayer(getBoard().notes);
    if (note.z < highest) patchNote(note.id, {z: highest + 1});
  }
  function remove(id: string) {
    select(null);
    changeBoard(items => items.filter(note => note.id !== id));
    board.current?.focus({preventScroll:true});
  }
  return <>
    <Header status={status}/>
    <main className="workspace" aria-label="付箋ボード" onKeyDown={e => {
      if (e.key === "Escape" && !e.nativeEvent.isComposing) {
        select(null); board.current?.focus({preventScroll:true});
      }
    }}>
      <div id="board" ref={board} tabIndex={0} aria-label="付箋の配置エリア">
        <div id="canvas" ref={canvas}>
          {notes.map(note => <Note key={note.id} note={note} selected={selectedId === note.id}
            onSelect={() => selectNote(note)} onEdit={text => patchNote(note.id, {text})}
            onMove={(x,y) => patchNote(note.id,{x,y})} onMoving={() => links.current?.refresh()}
            onDelete={() => remove(note.id)}/>)}
        </div>
      </div>
      <Toolbar color={color} onColor={setColor} selected={selected}
        onRecolor={value => selected && patchNote(selected.id,{color:value})}
        onDelete={() => selected && remove(selected.id)}/>
      {!notes.length && <EmptyBoard/>}
      <div className="board-footer"><span className="counter"><i className="count-mark" aria-hidden="true"/>
        <span id="count">付箋 {notes.length}枚</span></span>
        <span className="edit-tip">本文をクリックして編集 · 上端をドラッグして移動</span></div>
    </main>
  </>;
}
