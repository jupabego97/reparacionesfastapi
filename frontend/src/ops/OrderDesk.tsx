import { useAuth } from '../contexts/AuthContext'
import Transfer from './Transfer'
import { useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { QRCodeSVG } from 'qrcode.react'
import { Check, Printer, MessageCircle, MapPin, ArrowRight } from 'lucide-react'
import { workshop, type UserInfo } from '../api/client'
import { toWhatsAppUrl } from '../utils/whatsappUrl'
import { dateText, phases, type Order, type Report } from './model'

type Entry = {
  action: string
  at: string
  by: string
  note?: string
  value?: string
  owner?: number
  previousOwner?: number | null
  previous?: string
  task?: string
  due?: string
}
type Detail = { row: Order; events: Entry[] }
export default function OrderDesk({
  id,
  users,
  dirty,
}: {
  dirty: (pending: boolean) => void
  id: number
  users: UserInfo[]
}) {
  const drafts = useRef(new Set<string>())
  const [hasDraft, setHasDraft] = useState(false)
  function draft(field: string, editing: boolean) {
    if (editing) drafts.current.add(field)
    else drafts.current.delete(field)
    setHasDraft(drafts.current.size > 0)
    dirty(drafts.current.size > 0)
  }
  const { user } = useAuth()
  const client = useQueryClient()
  const key = ['ops-order', id]
  const path = 'operaciones/' + id
  const { data, isError, refetch } = useQuery({
    queryKey: key,
    queryFn: () => workshop<Detail>(path),
    refetchOnWindowFocus: false,
  })
  const [message, setMessage] = useState('')
  const [reset, setReset] = useState(0)
  const [busy, setBusy] = useState(false)
  const [print, setPrint] = useState(false)
  const [error, setError] = useState('')
  const [extra, setExtra] = useState(false)
  const [contact, setContact] = useState('')
  if (!data)
    return (
      <p>
        {isError ? 'No se pudo abrir esta orden.' : 'Consultando…'}
        <button onClick={() => void refetch()}>Actualizar</button>
      </p>
    )
  const r = data.row
  const mayEdit = (item: {owner: number | null; attention?: {orphan: boolean}}) =>
    user?.role === 'admin' || item.owner === user?.id || item.attention?.orphan || !item.owner
  const url = location.origin + '/#/orden/' + id
  const places = client
    .getQueriesData<Report>({ queryKey: ['ops'] })
    .flatMap(([, report]) => report?.locations || [])
  const person = (owner: number | null) =>
    users.find((u) => u.id === owner)?.full_name || 'Sin asignar'
  const send = async (action: string, fields: Record<string, unknown> = {}) => {
    if (busy) return false
    if (!navigator.onLine) {
      setError('Sin conexión. Conserva la ventana abierta y vuelve a guardar al reconectar.')
      return false
    }
    const field = action === 'reasignar' ? 'reasignar-' + (fields.value ?? '') : action
    if (['etapa','automatico','reasignar'].includes(action)
      && [...drafts.current].some(k => k !== field && !(action === 'reasignar' && k.startsWith('reasignar-')))) {
      setError('Guarda o descarta primero los cambios pendientes de Operación.')
      return false
    }
    setBusy(true)
    setMessage('')
    setError('')
    try {
      const updated = await workshop<Detail>(path, {
        action,
        version: r.version,
        fileVersion: r.fileVersion,
        status: r.status,
        ...fields,
      })
      draft(field, false)
      client.setQueryData(key, updated)
      for (const k of [
        'ops',
        'tarjetas-board',
        'carga-v2',
        'historial',
        'tarjeta-detail',
        'ficha',
      ])
        void client.invalidateQueries({ queryKey: [k] })
      if (action === 'contacto') setContact('')
      if (action === 'tarea') setExtra(false)
      setMessage('Guardado en la orden #' + id)
      return true
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo guardar')
      return false
    } finally {
      setBusy(false)
    }
  }
  const form = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    return new FormData(e.currentTarget)
  }
  const link = toWhatsAppUrl(
    r.phone,
    'Hola ' +
      r.name +
      ', te escribimos de Nanotronics sobre la orden #' +
      r.id +
      '. ' +
      contact,
  )
  const done = r.status === 'listos'
  return (
    <div className="desk" onChangeCapture={e => {
      const input = e.target as HTMLInputElement
      const field = input.closest('form')?.dataset.draft
      if (field) draft(field, true)
    }}>
      <div className="desk-title">
        <div>
          <small>
            {phases[r.phase]} · #{id}
          </small>
          <h2>{r.task}</h2>
          <p>
            {person(r.owner)} · {dateText(r.due)}
          </p>
        </div>
        <button
          onClick={() => {
            setPrint(true)
            setTimeout(() => {
              window.print()
              setPrint(false)
            }, 150)
          }}
        >
          <Printer size={16} /> Etiqueta QR
        </button>
      </div>
      {!done && <div className="nano-signals" data-rank={r.attention?.rank}>
        <b>{r.attention?.escalated ? 'Escalado · ' : ''}{r.manual ? 'Compromiso personalizado' : 'Acción automática'}</b>
        <span>{r.attention?.reasons.join(' · ') || 'Dentro del plazo'}</span>
        <small>Última actividad · {dateText(r.activity)}</small>
      </div>}
      {print &&
        createPortal(
          <div className="print-qr">
            <QRCodeSVG value={url} size={124} level="M" marginSize={3} />
            <div>
              <strong>NANO · #{id}</strong>
              <p>{r.equipment}</p>
              <p>{r.location}</p>
            </div>
          </div>,
          document.body,
        )}
      {error && (
        <div role="alert">
          {error}{' '}
          <button
            onClick={() => {
              setError('')
              if (drafts.current.size && !confirm('¿Recargar la orden? Se descartarán los cambios de Operación.')) return
              drafts.current.clear(); setHasDraft(false)
              dirty(false)
              setContact('')
              setExtra(false)
              setReset(n => n + 1)
              void refetch()
            }}
          >
            Recargar
          </button>
        </div>
      )}
      {message && <div role="status">{message}</div>}
      {hasDraft && <button type="button" disabled={busy} onClick={() => {
        if (!confirm('¿Descartar los cambios sin guardar de Operación?')) return
        drafts.current.clear(); setHasDraft(false)
        dirty(false)
        setContact('')
        setExtra(false)
        setReset(n => n + 1)
        setError('')
      }}>Descartar borradores de Operación</button>}
      {!done && (
        <fieldset key={reset} disabled={busy}>
          <section>
            <h3>Avanzar en el taller</h3>
            {r.blocked && <p>Bloqueada · {r.blocked}</p>}
            {r.decision !== 'borrador' && <p>Cotización {r.decision}</p>}
            {r.phase === 'calidad' && !r.quality && (
              <form data-draft="calidad"
                onSubmit={(e) => {
                  const f = form(e)
                  void send('calidad', {
                    checks: f.getAll('checks'),
                    note: f.get('note'),
                  })
                }}
              >
                {[
                  'Funciona según la intervención',
                  'Estado físico revisado',
                  'Accesorios completos',
                ].map((l, i) => (
                  <label key={l}>
                    <input
                      required
                      type="checkbox"
                      name="checks"
                      value={['funcion', 'estado', 'accesorios'][i]}
                    />
                    {l}
                  </label>
                ))}
                <label>
                  Prueba realizada
                  <input required name="note" maxLength={500} />
                </label>
                <button className="op-primary">Aprobar control</button>
              </form>
            )}
            {r.quality && (
              <p>
                Control aprobado por {r.quality.by} · {r.quality.note}
              </p>
            )}
            {r.next.map((k) => (
              <button
                key={k}
                className={r.next[0] === k ? 'op-primary' : ''}
                disabled={!!r.blocked || (k === 'entrega' && !r.quality)}
                onClick={() => {
                  const note =
                    k === 'devolucion' ? prompt('Motivo de la devolución') : ''
                  if (note === null) return
                  if (
                    ['entregado', 'devuelto'].includes(k) &&
                    !confirm(
                      '¿Confirmas que el cliente recibió el equipo? La orden quedará cerrada.',
                    )
                  )
                    return
                  void send('etapa', { value: k, note })
                }}
              >
                <ArrowRight size={14} />
                {phases[k]}
              </button>
            ))}
          </section>
          <section>
            <h3>Compromisos</h3>
            {mayEdit(r) && <Transfer people={users} owner={r.owner} send={send} onCancel={() => draft('reasignar-',false)}/>}
            {r.manual && mayEdit(r) && <button type="button" onClick={() => {
              if (confirm('¿Restaurar la acción de la etapa y la fecha límite a las 18 h?')) void send('automatico')
            }}>Volver a automático</button>}
            {!mayEdit(r) && !extra && <button type="button" onClick={() => setExtra(true)}>+ Otra tarea</button>}
            {(mayEdit(r) || extra) && <form
              data-draft={extra ? 'tarea' : 'compromiso'}
              key={JSON.stringify([r.task,r.due,r.owner,extra])}
              onSubmit={(e) => {
                const f = form(e)
                void send(extra ? 'tarea' : 'compromiso', {
                  value: f.get('task'),
                  owner: Number(f.get('owner') || r.owner),
                  due: f.get('due'),
                })
              }}
            >
              <label>
                {extra ? 'Nueva tarea' : 'Próxima acción'}
                <input
                  required
                  name="task"
                  maxLength={120}
                  defaultValue={extra ? '' : r.task}
                />
              </label>
              <div className="op-pair">
                <label>
                  Responsable
                  <select name="owner" required defaultValue={extra ? user?.id : r.owner || ''}
                    disabled={!extra && !!r.owner}>
                    <option value="">Seleccionar</option>
                    {users
                      .filter((u) => u.is_active)
                      .map((u) => (
                        <option key={u.id} value={u.id}>
                          {u.full_name}
                        </option>
                      ))}
                  </select>
                </label>
                <label>
                  Plazo en Colombia
                  <input
                    required
                    type="datetime-local"
                    name="due"
                    defaultValue={r.due}
                  />
                </label>
              </div>
              <button className="op-primary">
                {extra ? 'Añadir tarea' : 'Guardar compromiso'}
              </button>
              <button type="button" onClick={() => {
                const field = extra ? 'tarea' : 'compromiso'
                if (drafts.current.has(field) && !confirm('¿Descartar los cambios de esta tarea?')) return
                draft(field, false)
                setExtra(!extra)
              }}>
                {extra ? 'Cancelar' : '+ Otra tarea'}
              </button>
            </form>}
            {r.tasks?.map((t) => (
              <div key={t.id} className="desk-task">
                <span>
                  {t.done ? <s>{t.task}</s> : t.task}
                  <small>
                    {person(t.owner)} · {dateText(t.due)}
                  </small>
                  {!t.done && <small>{t.attention?.reasons.join(' · ')}</small>}
                </span>
                {mayEdit(t) && !t.done && <Transfer people={users} owner={t.owner} taskId={t.id} send={send} onCancel={() => draft('reasignar-' + t.id,false)}/>}
                {(mayEdit(t) || !users.some(u => u.id === t.owner && u.is_active)) && <button
                  onClick={() =>
                    void send(t.done ? 'deshacer' : 'completar', {
                      value: t.id,
                    })
                  }
                >
                  {t.done ? 'Reabrir' : 'Completar'}
                </button>}
              </div>
            ))}
          </section>
          <section>
            <h3>
              <MapPin size={18} /> Custodia física
            </h3>
            <form
              data-draft="custodia"
              key={r.location}
              onSubmit={(e) => {
                const f = form(e)
                void send('custodia', {
                  value: f.get('place'),
                  accessories: f.get('items'),
                })
              }}
            >
              <label>
                Estante, mesa o casillero
                <input
                  list="places"
                  name="place"
                  required
                  defaultValue={r.location}
                  maxLength={120}
                  placeholder="Ej. A-03"
                />
              </label>
              <datalist id="places">
                {[...new Set(places)].map((l) => (
                  <option key={l} value={l} />
                ))}
              </datalist>
              <label>
                Accesorios recibidos
                <input
                  name="items"
                  maxLength={300}
                  defaultValue={r.accessories}
                />
              </label>
              <button className="op-primary">Registrar ubicación</button>
              {r.location && (
                <button type="button" onClick={() => void send('verificar')}>
                  <Check size={16} /> Verifiqué en {r.location}
                </button>
              )}
            </form>
            {r.verified && <p>Última verificación · {dateText(r.verified)}</p>}
          </section>
          <section>
            <h3>
              <MessageCircle size={18} /> Contacto manual
            </h3>
            <label>
              Mensaje o resultado de la llamada
              <textarea
                maxLength={500}
                value={contact}
                onChange={(e) => { setContact(e.target.value); draft('contacto', !!e.target.value) }}
              />
            </label>
            {link && (
              <a href={link} target="_blank" rel="noreferrer">
                Abrir WhatsApp ↗
              </a>
            )}
            <button
              disabled={!contact.trim()}
              onClick={() => void send('contacto', { note: contact })}
            >
              Registrar contacto
            </button>
            <p>
              Solo se registra en la bitácora. El envío se hace desde WhatsApp.
            </p>
          </section>
        </fieldset>
      )}
      <section>
        <h3>Bitácora de operación</h3>
        {!data.events.length && <p>Aún no se han registrado movimientos.</p>}
        {data.events.map((e, i) => (
          <div className="desk-event" key={i}>
            <b>{e.action}</b>{' '}
            {e.action === 'Reasignación' && <span>{person(e.previousOwner ?? null)} → {person(e.owner ?? null)} · </span>}
            {e.previous && (phases[e.previous] || e.previous) + ' → '}
            {e.value && (phases[e.value] || e.value)} {e.task} {e.note}
            <small>
              {e.by} · {dateText(e.at)}
              {e.due ? ' · Plazo ' + dateText(e.due) : ''}
            </small>
          </div>
        ))}
      </section>
    </div>
  )
}
