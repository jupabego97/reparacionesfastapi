import { useEffect, useRef, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Search, X } from 'lucide-react'
import { workshop } from '../api/client'
import { matchesOrder, phases, type Report } from './model'

export default function Finder({ uid, open }: { uid: number; open: (id: number) => void }) {
  const ref = useRef<HTMLDialogElement>(null)
  const [visible, setVisible] = useState(false)
  const [text, setText] = useState('')
  const [index, setIndex] = useState(0)
  function show() {
    if (document.querySelector('.modal-overlay, dialog[open]')) return
    setIndex(0)
    setText('')
    setVisible(true)
    ref.current?.showModal()
    ref.current?.querySelector('input')?.focus()
  }
  useEffect(() => {
    function shortcut(e: KeyboardEvent) {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        show()
      }
    }
    window.addEventListener('keydown', shortcut)
    return () => window.removeEventListener('keydown', shortcut)
  }, [])
  const query = useQuery({
    queryKey: ['ops', uid, 365],
    queryFn: () => workshop<Report>('operaciones?days=365'),
    enabled: visible,
  })
  const rows = visible ? (query.data?.rows ?? []).filter(r => matchesOrder(r, text))
    .sort((a,b) => Number(b.id === Number(text.replace(/^#/, ''))) - Number(a.id === Number(text.replace(/^#/, '')))
      || Number(a.status === 'listos') - Number(b.status === 'listos') || b.id - a.id).slice(0,12) : []
  const current = Math.min(index, rows.length - 1)
  function select(id: number) {
    ref.current?.close()
    open(id)
  }
  return <>
    <button className="header-btn" title="Buscar órdenes (Ctrl o ⌘ + K)" aria-label="Buscar órdenes" onClick={show}>
      <Search size={17}/><span className="btn-text"> Buscar</span>
    </button>
    <dialog ref={ref} aria-label="Buscar órdenes del taller" className="nano-finder" onClose={() => setVisible(false)}
      onKeyDown={e => e.stopPropagation()}>
      <div><Search size={19}/>
        <input aria-label="Orden, cliente, teléfono o serie" placeholder="Orden, cliente, teléfono o serie" value={text}
          onChange={e => { setText(e.target.value); setIndex(0) }}
          onKeyDown={e => {
            if (e.key === 'Enter' && rows[current]) select(rows[current].id)
            if (['ArrowDown','ArrowUp'].includes(e.key) && rows.length) {
              e.preventDefault()
              const next = (current + (e.key === 'ArrowDown' ? 1 : -1) + rows.length) % rows.length
              setIndex(next)
              ref.current?.querySelectorAll('.find-result')[next]?.scrollIntoView({block:'nearest'})
            }
          }}/>
        <button aria-label="Cerrar búsqueda" onClick={() => ref.current?.close()}><X size={18}/></button>
      </div>
      <small>Abiertas · Entregas del último año · Garantías vigentes</small>
      {query.isError ? <button onClick={() => void query.refetch()}>Error al consultar. Reintentar</button>
        : !query.data ? <p>Buscando…</p> : !rows.length && <p>Sin coincidencias</p>}
      {rows.map((r,i) => <button className="find-result" key={r.id} data-active={current === i} onClick={() => select(r.id)}>
        <b>#{r.id} · {r.name}</b><small>{phases[r.phase]} · {r.location || 'Sin ubicación'}</small>
        <span>{r.equipment || r.problem}</span>
      </button>)}
    </dialog>
  </>
}
