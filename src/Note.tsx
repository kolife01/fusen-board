import { useRef } from 'react'
import type { KeyboardEvent, PointerEvent } from 'react'
import type { NoteData } from './storage'

interface Props {
  note: NoteData
  selected: boolean
  onSelect: () => void
  onEdit: (text: string) => void
  onMove: (x: number, y: number) => void
  onMoving: () => void
  onDelete: () => void
}

export function Note({ note, selected, onSelect, onEdit, onMove, onMoving, onDelete }: Props) {
  const card = useRef<HTMLElement>(null)
  const drag = useRef<{ id: number; dx: number; dy: number } | null>(null)

  function clamp(x: number, y: number) {
    const element = card.current!
    const canvas = element.parentElement!
    return {
      x: Math.round(Math.max(0, Math.min(canvas.clientWidth - element.offsetWidth, x))),
      y: Math.round(Math.max(0, Math.min(canvas.clientHeight - element.offsetHeight, y)))
    }
  }

  function start(event: PointerEvent<HTMLDivElement>) {
    if (event.button !== 0 || !event.isPrimary) return
    const bounds = card.current!.getBoundingClientRect()
    drag.current = { id: event.pointerId, dx: event.clientX - bounds.left, dy: event.clientY - bounds.top }
    event.currentTarget.setPointerCapture(event.pointerId)
    card.current!.classList.add('is-dragging')
  }

  function move(event: PointerEvent<HTMLDivElement>) {
    const active = drag.current
    if (!active || active.id !== event.pointerId) return
    const element = card.current!
    const bounds = element.parentElement!.getBoundingClientRect()
    const point = clamp(event.clientX - bounds.left - active.dx, event.clientY - bounds.top - active.dy)
    element.style.left = point.x + 'px'
    element.style.top = point.y + 'px'
    onMoving()
  }

  function finish(event: PointerEvent<HTMLDivElement>) {
    if (drag.current?.id !== event.pointerId) return
    if (event.type === 'pointerup') move(event)
    const element = card.current!
    drag.current = null
    element.classList.remove('is-dragging')
    onMove(element.offsetLeft, element.offsetTop)
  }

  function key(event: KeyboardEvent<HTMLDivElement>) {
    const steps: Record<string, [number, number]> = {
      ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1]
    }
    if (event.key === 'Delete' || event.key === 'Backspace') {
      event.preventDefault()
      onDelete()
    } else if (steps[event.key]) {
      event.preventDefault()
      const [dx, dy] = steps[event.key]
      const step = event.shiftKey ? 1 : 10
      const point = clamp(note.x + dx * step, note.y + dy * step)
      onMove(point.x, point.y)
    }
  }

  return <article ref={card} data-id={note.id} data-color={note.color}
    className={'note' + (selected ? ' is-selected' : '')}
    onPointerDown={onSelect} onFocus={onSelect}
    style={{ left: note.x, top: note.y, zIndex: note.z }}>
    <div className="note-grip" tabIndex={0} role="group" aria-label="付箋を移動"
      title="ドラッグまたは矢印キーで移動" onPointerDown={start} onPointerMove={move}
      onPointerUp={finish} onPointerCancel={finish} onLostPointerCapture={finish} onKeyDown={key} />
    <textarea className="note-text" aria-label="付箋の本文" placeholder="メモを書く…"
      value={note.text} onChange={event => onEdit(event.target.value)} />
  </article>
}
export default Note
