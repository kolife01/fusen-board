import { useState } from 'react'
import type { Color, NoteData } from './storage'
import './controls.css'

const colors: [Color, string][] = [
  ['yellow', '黄色'], ['pink', 'ピンク'], ['blue', '水色'], ['green', '緑'], ['purple', '紫']
]

interface Props {
  color: Color
  onColor: (color: Color) => void
  selected: NoteData | null
  onRecolor: (color: Color) => void
  onDelete: () => void
}

function Swatches({ current, choose }: { current: Color; choose: (color: Color) => void }) {
  return colors.map(([value, name]) =>
    <button key={value} type="button" data-color={value} aria-label={name} title={name}
      aria-pressed={value === current} onClick={() => choose(value)}><i /></button>)
}

function Selection({ note, recolor, remove }: { note: NoteData; recolor: (color: Color) => void; remove: () => void }) {
  const [open, setOpen] = useState(false)
  return <div id="selection-tools" aria-label="選択中の付箋の操作" role="group">
    <span className="selection-label">選択中の付箋</span>
    <button id="selection-color" type="button" data-color={note.color} aria-expanded={open}
      aria-label="選択中の付箋の色を変更" onClick={() => setOpen(!open)}><i />色を変更</button>
    <button id="selection-delete" type="button" aria-label="選択中の付箋を削除" onClick={remove}>削除</button>
    {open && <div id="selection-palette" role="group" aria-label="選択中の付箋の色">
      <Swatches current={note.color} choose={color => { recolor(color); setOpen(false) }} />
    </div>}
  </div>
}

export function Toolbar({ color, onColor, selected, onRecolor, onDelete }: Props) {
  return <div className="tools">
    <div className="toolbar" role="group" aria-label="ボードの操作">
      <button id="add" type="button"><span className="plus" aria-hidden="true" />付箋を追加</button>
      <div id="palette" role="group" aria-label="新しく貼る付箋の色"><Swatches current={color} choose={onColor} /></div>
      <button id="connect" className="line-control" type="button" aria-pressed="false">線でつなぐ</button>
      <button id="remove-line" className="line-control" type="button" hidden>線を削除</button>
    </div>
    <span id="line-status" role="status" />
    {selected && <Selection key={selected.id} note={selected} recolor={onRecolor} remove={onDelete} />}
  </div>
}
export default Toolbar
