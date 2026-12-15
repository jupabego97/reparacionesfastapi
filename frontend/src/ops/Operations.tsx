import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import {
  ArrowUpRight,
  Workflow,
  Boxes,
  ChevronRight,
  CircleDollarSign,
  ClipboardCheck,
  Clock3,
  Columns3,
  Contact,
  FileCheck,
  Gauge,
  Laptop,
  MapPin,
  PackageOpen,
  Search,
  ShieldCheck,
  UserRound,
  ChartNoAxesCombined,
  RefreshCw,
  Settings2,
  ListChecks,
} from 'lucide-react'
import { workshop, type UserInfo } from '../api/client'
import {
  cop,
  dateText,
  keyText,
  phases,
  queue,
  totals,
  type Order,
  type Report,
} from './model'

const sections = [
  ['inicio', 'Inicio', Gauge],
  ['atencion', 'Seguimiento', Clock3],
  ['mias', 'Mi trabajo', ListChecks],
  ['tablero', 'Reparaciones', Columns3],
  ['etapas', 'Etapas', Workflow],
  ['custodia', 'Custodia', MapPin],
  ['clientes', 'Clientes', Contact],
  ['equipos', 'Equipos', Laptop],
  ['cotizaciones', 'Cotizaciones', FileCheck],
  ['repuestos', 'Repuestos', Boxes],
  ['garantias', 'Garantías', ShieldCheck],
  ['finanzas', 'Finanzas', CircleDollarSign],
  ['rendimiento', 'Desempeño', ChartNoAxesCombined],
  ['opciones', 'Configuración', Settings2],
] as const
export function Navigation({
  page,
  go,
  admin,
}: {
  page: string
  go: (p: string) => void
  admin: boolean
}) {
  return (
    <nav className="op-nav" aria-label="Secciones del taller">
      <div className="op-brand">
        <b>N</b>Nanotronics
      </div>
      {sections
        .filter(([k]) => k !== 'finanzas' || admin)
        .map(([id, label, Icon]) => (
          <button
            key={id}
            aria-current={page === id ? 'page' : undefined}
            onClick={() => go(id)}
          >
            <Icon size={18} />
            {label}
          </button>
        ))}
      <small>
        EL CARMEN DE VIBORAL
        <br />
        Servicio técnico · V2
      </small>
    </nav>
  )
}
type Props = {
  page: string
  user: UserInfo
  users: UserInfo[]
  open: (id: number) => void
  go: (p: string) => void
}
export default function Operations({ page, user, users, open, go }: Props) {
  const [search, setSearch] = useState('')
  const [filter, setFilter] = useState('')
  const [actor, setActor] = useState('')
  const [days, setDays] = useState(90)
  const [limit, setLimit] = useState(60)
  const query = useQuery({
    queryKey: ['ops', user.id, days],
    queryFn: () => workshop<Report>('operaciones?days=' + days),
    refetchInterval: 30000,
  })
  const d = query.data
  if (!d)
    return (
      <main className="op-page">
        <p role="status">
          {query.isError
            ? 'No se pudieron consultar las órdenes.'
            : 'Consultando el taller…'}
        </p>
        <button onClick={() => void query.refetch()}>Reintentar</button>
      </main>
    )
  const today = d.now.slice(0, 10)
  const active = d.rows.filter((r) => !r.closed && r.status !== 'listos')
  const closed = d.rows.filter((r) => r.closed && r.closed >= d.start)
  const tasks = queue(active)
  const alerts = tasks.filter(r => r.attention?.escalated)
  const idle = tasks.filter(r => r.attention?.idle)
  const unowned = tasks.filter(r => r.attention?.orphan ?? !r.owner)
  const focused = page === 'atencion' || page === 'mias'
  const overdue = tasks.filter((r) => r.due && r.due < d.now)
  const due = tasks.filter((r) => r.due?.startsWith(today))
  const blocked = active.filter((r) => r.blocked)
  const unplaced = active.filter((r) => !r.location)
  const verify = active.filter((r) => !r.verified?.startsWith(today))
  const money = totals(closed)
  const owner = (id: number | null) =>
    users.find((u) => u.id === id)?.full_name || 'Sin asignar'
  const metrics: [string, Order[], typeof Gauge, string][] = [
    ['En taller', active, PackageOpen, 'teal'],
    ['Vencidos', overdue, Clock3, 'red'],
    ['Para hoy', due, ClipboardCheck, 'blue'],
    ['Sin responsable', unowned, UserRound, 'gold'],
    ['Bloqueados', blocked, ShieldCheck, 'red'],
    ['Sin ubicación', unplaced, MapPin, 'gold'],
    ['Por verificar', verify, ClipboardCheck, 'blue'],
    [
      'Por recoger',
      active.filter((r) => ['entrega', 'devolucion'].includes(r.phase)),
      PackageOpen,
      'teal',
    ],
  ]
  const pages: Record<string, Order[]> = {
    inicio: tasks,
    atencion: tasks,
    etapas: active,
    mias: tasks.filter((r) => r.owner === user.id),
    custodia: active,
    clientes: d.rows,
    equipos: d.rows,
    cotizaciones: d.rows.filter(
      (r) => r.decision !== 'borrador' || r.quote > 0,
    ),
    repuestos: d.rows.filter((r) => r.parts.length || r.phase === 'repuesto'),
    garantias: d.rows.filter((r) => r.origin || r.expires),
    finanzas: closed,
    opciones: active,
  }
  const source = pages[page] || tasks
  const follow: typeof metrics = [
    ['Escalados', alerts, ShieldCheck, 'red'],
    ['Sin seguimiento', idle, Clock3, 'gold'],
    ['Por asignar', unowned, UserRound, 'gold'],
    ['Próximas 2 h', tasks.filter(r => r.attention?.reasons.includes('Vence en 2 h o menos')), Clock3, 'blue'],
  ]
  const options = page === 'atencion' ? follow :
    page === 'custodia' ? metrics.slice(5, 7) : page === 'inicio' ? metrics : []
  let rows = options.find(([label]) => label === filter)?.[1] || source
  if (!options.length && filter)
    rows = rows.filter((r) => r.phase === filter || r.decision === filter)
  if (page === 'atencion' && actor) rows = rows.filter(r => String(r.owner) === actor)
  const entries = rows.filter((r) =>
    keyText(
      [
        r.id,
        r.name,
        r.equipment,
        r.phone,
        r.problem,
        r.location,
        r.task,
        owner(r.owner),
        r.parts.map((p) => p.nombre).join(' '),
        r.client ? 'C-' + r.client : '',
        r.device ? 'E-' + r.device : '',
      ].join(' '),
    ).includes(keyText(search.trim())),
  )
  const home = page === 'inicio'
  const title = sections.find((s) => s[0] === page)?.[1]
  const directory = ['clientes', 'equipos'].includes(page)
  const groups = new Map<string, Order[]>()
  if (directory)
    for (const r of entries) {
      const key =
        page === 'clientes'
          ? r.client
            ? 'C-' + r.client
            : 'Orden ' + r.id
          : r.device
            ? 'E-' + r.device
            : 'Orden ' + r.id
      groups.set(key, [...(groups.get(key) || []), r])
    }
  const names: Record<string, string> = {
    custodia: 'Ubicación y verificación',
    cotizaciones: 'Autorización',
    repuestos: 'Piezas registradas',
    garantias: 'Cobertura',
    finanzas: 'Contribución',
    clientes: 'Contacto',
    equipos: 'Marca, modelo y serie',
  }
  function context(r: Order) {
    switch (page) {
      case 'custodia':
        return (
          (r.location || 'Sin ubicación') +
          ' · ' +
          (r.verified?.startsWith(today) ? 'Verificado hoy' : 'Por verificar')
        )
      case 'cotizaciones':
        return r.decision + (d?.admin ? ' · ' + cop(r.quote) : '')
      case 'repuestos':
        return (
          r.parts.map((p) => p.cantidad + ' × ' + p.nombre).join(', ') ||
          'Por definir'
        )
      case 'garantias':
        return [
          r.origin ? 'Reingreso de #' + r.origin : '',
          r.expires
            ? (r.expires >= today ? 'Vigente hasta ' : 'Venció ') + r.expires
            : '',
        ]
          .filter(Boolean)
          .join(' · ')
      case 'finanzas':
        return r.amount == null || !r.fileVersion
          ? 'Información incompleta'
          : cop(r.amount - r.cost)
      case 'clientes':
        return r.phone || 'Sin teléfono'
      case 'equipos':
        return r.equipment || 'Sin identificación'
      default:
        return r.task
    }
  }
  const line = (r: Order, i: number) => (
    <button className="op-row" key={r.id + '-' + i} onClick={() => open(r.id)}>
      <span>
        <small>
          #{r.id} · {phases[r.phase]}
        </small>
        <b>{r.name}</b>
        <em>{r.equipment || r.problem}</em>
      </span>
      <span>
        <b>{context(r)}</b>
        {(home || focused) && r.attention && <span className="nano-reasons" data-rank={r.attention.rank}>
          {r.attention.escalated && <strong>Escalado</strong>}
          {r.attention.reasons.join(' · ')}
        </span>}
        <em>
          {r.blocked
            ? owner(r.owner) + ' · ' + r.blocked
            : page === 'custodia'
              ? r.accessories
              : owner(r.owner)}
        </em>
      </span>
      <span className={r.due && r.due < d.now ? 'late' : ''}>
        {r.closed || dateText(r.due)}
        <em>
          {r.contact
            ? 'Contacto ' + dateText(r.contact)
            : r.location || 'Sin ubicación'}
        </em>
      </span>
      <ChevronRight size={16} />
    </button>
  )
  return (
    <main className="op-page">
      <div className="op-wrap">
        <header className="op-top">
          <div>
            <small>
              {new Date(today + 'T12:00:00-05:00').toLocaleDateString('es-CO', {
                weekday: 'long',
                day: 'numeric',
                month: 'long',
                timeZone: 'America/Bogota',
              })}{' '}
              · {d.now.slice(11)} BOG
            </small>
            <h1>{home ? 'Operación del taller' : title}</h1>
          </div>
          <div>
            {!home && !focused && (
              <select
                aria-label="Historial de entregas"
                value={days}
                onChange={(e) => setDays(+e.target.value)}
              >
                {[30, 90, 365].map((n) => (
                  <option key={n} value={n}>
                    Entregas · {n} días
                  </option>
                ))}
              </select>
            )}
            <button
              onClick={() => void query.refetch()}
              aria-label="Actualizar"
            >
              <RefreshCw size={16} />
            </button>
          </div>
        </header>
        {query.isError && (
          <p role="alert">
            Falló la actualización. Se muestran datos anteriores.
          </p>
        )}
        {home && (
          <div className="op-summary">
            <div>
              <b>
                {overdue.length
                  ? overdue.length + ' compromisos vencidos'
                  : 'Sin compromisos vencidos'}
              </b>
              <p>
                {active.filter((r) => r.decision === 'pendiente').length}{' '}
                cotizaciones esperan respuesta ·{' '}
                {active.filter((r) => r.phase === 'repuesto').length} equipos
                esperan repuesto
              </p>
            </div>
            <button onClick={() => go('atencion')}>
              Seguimiento · {alerts.length} escalados <ArrowUpRight size={17} />
            </button>
          </div>
        )}
        {focused && <div className="nano-brief">
          <div><b>{page === 'mias' ? 'Tus compromisos' : 'Prioridades del taller'}</b>
            <p>Primero los escalados, luego los vencidos, bloqueos y plazos cercanos. Se actualiza cada 30 segundos.</p>
          </div>
          <details><summary>Cómo se prioriza</summary>
            <p>Una tarea se escala al acumular 24 h de retraso o al vencer bloqueada o sin responsable activo.
            Tras 48 h sin seguimiento se escala la acción principal. Las horas son corridas, incluidos domingos.
            El contacto, las pruebas, las etapas y las tareas completadas registran actividad.</p>
          </details>
        </div>}
        {options.length > 0 && (
          <div className="op-metrics">
            {options.map(([label, items, Icon, tone]) => (
              <button
                key={label}
                className={tone}
                aria-pressed={filter === label}
                onClick={() => setFilter(filter === label ? '' : label)}
              >
                <Icon size={18} />
                <b>{items.length}</b>
                <span>{label}</span>
              </button>
            ))}
          </div>
        )}
        {page === 'finanzas' && d.admin && (
          <>
            <div className="op-money">
              {[
                ['Valor final', cop(money.amount)],
                ['Costos directos', cop(money.costs)],
                ['Contribución', cop(money.margin)],
                [
                  'Por hora',
                  money.perHour == null ? 'Sin horas' : cop(money.perHour),
                ],
                ['Por cobrar', cop(money.balance)],
                [
                  'Propuestas rechazadas',
                  cop(
                    d.rows
                      .filter((r) => r.decision === 'rechazada')
                      .reduce((s, r) => s + r.quote, 0),
                  ),
                ],
              ].map(([k, v]) => (
                <div key={k}>
                  {k}
                  <b>{v}</b>
                </div>
              ))}
            </div>
            <p>
              Desde {d.start} · {money.count} de {closed.length} cierres con
              ficha y valor final. {money.unknown} sin dato de pago. La
              contribución excluye gastos indirectos. Las propuestas rechazadas
              incluyen órdenes abiertas.
            </p>
          </>
        )}
        {page === 'opciones' && (
          <section className="op-box">
            <h2>Preferencias del taller</h2>
            <p>
              Los plazos usan la hora de Bogotá. Sin hora explícita, se usa la
              fecha límite a las 18:00. Las ubicaciones se crean al registrar un
              movimiento.
            </p>
            <label>
              Al entrar, mostrar{' '}
              <select
                defaultValue={
                  localStorage.getItem('nano-home-' + user.id) || 'inicio'
                }
                onChange={(e) =>
                  localStorage.setItem('nano-home-' + user.id, e.target.value)
                }
              >
                <option value="inicio">Inicio</option>
                <option value="tablero">Reparaciones</option>
                <option value="mias">Mi trabajo</option>
                <option value="atencion">Seguimiento</option>
                <option value="etapas">Etapas</option>
              </select>
            </label>
          </section>
        )}
        {home && (
          <div className="op-stage">
            {Object.entries(phases)
              .slice(0, 8)
              .map(([k, label]) => (
                <span key={k}>
                  {label} <b>{active.filter((r) => r.phase === k).length}</b>
                </span>
              ))}
          </div>
        )}
        <div className={home ? 'op-columns' : ''}>
          <section className="op-box">
            <div className="op-tools">
              <h2>
                {home ? filter || 'Próximos compromisos' : filter && options.length ? filter : title}{' '}
                <small>{directory ? groups.size : entries.length}</small>
              </h2>
              <label>
                <Search size={16} />
                <input
                  type="search"
                  aria-label="Buscar en la vista"
                  placeholder="Orden, cliente, serie…"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                />
              </label>
              {page === 'atencion' && <select aria-label="Filtrar responsable" value={actor} onChange={e => setActor(e.target.value)}>
                <option value="">Todo el equipo</option>
                {users.filter(u => u.is_active).map(u => <option key={u.id} value={u.id}>{u.full_name || u.username}</option>)}
              </select>}
              {!options.length && (
                <select
                  aria-label="Filtro"
                  value={filter}
                  onChange={(e) => setFilter(e.target.value)}
                >
                  <option value="">Todos</option>
                  {(page === 'cotizaciones'
                    ? ['pendiente', 'aprobada', 'rechazada', 'borrador'].map(
                        (k) => [k, k],
                      )
                    : Object.entries(phases).slice(
                        0,
                        page === 'etapas' ? 8 : 10,
                      )
                  ).map(([k, l]) => (
                    <option key={k} value={k}>
                      {l}
                    </option>
                  ))}
                </select>
              )}
            </div>
            {directory && (
              <p>
                Historial de órdenes abiertas y entregas del período, incluidas
                garantías vigentes. Las fichas sin identificar se muestran por
                separado.
              </p>
            )}
            {page === 'etapas' ? (
              <div className="op-flow">
                {Object.entries(phases)
                  .slice(0, 8)
                  .filter(([k]) => !filter || filter === k)
                  .map(([k, label]) => {
                    const group = entries
                      .filter((r) => r.phase === k)
                      .sort((a, b) => (a.attention?.rank ?? 4) - (b.attention?.rank ?? 4) || a.due.localeCompare(b.due))
                    return (
                      <section key={k}>
                        <h3>
                          {label} · {group.length}
                        </h3>
                        {group.map((r) => (
                          <button key={r.id} onClick={() => open(r.id)}>
                            <small>
                              #{r.id} · {r.location || 'Sin ubicación'}
                            </small>
                            <strong>{r.name}</strong>
                            {r.equipment || r.problem}
                            <span>{r.task}</span>
                            <small>{owner(r.owner)}</small>
                            {r.attention?.escalated && <strong style={{color:'var(--alert)'}}>Escalado · {r.attention.reasons.join(' · ')}</strong>}
                            <b
                              style={{
                                color:
                                  r.blocked || r.due < d.now
                                    ? 'var(--alert)'
                                    : 'var(--sea)',
                              }}
                            >
                              {r.blocked ? 'Bloqueada · ' : ''}
                              {dateText(r.due)}
                            </b>
                          </button>
                        ))}
                      </section>
                    )
                  })}
              </div>
            ) : (
              <>
                {!directory && (
                  <div className="op-row op-head">
                    <span>Orden y equipo</span>
                    <span>{names[page] || 'Acción y responsable'}</span>
                    <span>Plazo / cierre</span>
                  </div>
                )}
                {directory
                  ? [...groups].slice(0, limit).map(([key, list]) => (
                      <details key={key}>
                        <summary>
                          {page === 'clientes'
                            ? list[0].name
                            : list[0].equipment || 'Sin serie'}{' '}
                          · {key} · {list.length} visitas
                        </summary>
                        {list.map(line)}
                      </details>
                    ))
                  : entries.slice(0, limit).map(line)}
                {!entries.length && (
                  <p className="op-empty">
                    No hay órdenes para esta selección.
                  </p>
                )}
                {(directory ? groups.size : entries.length) > limit && (
                  <button onClick={() => setLimit(limit + 60)}>
                    Mostrar más
                  </button>
                )}
              </>
            )}
          </section>
          {home && (
            <aside className="op-box">
              <h2>Carga del equipo</h2>
              <p>Compromisos abiertos</p>
              {[...users.filter((u) => u.is_active).map((u) => u.id), null].map(
                (id) => {
                  const count = id === null ? unowned.length : tasks.filter((r) => r.owner === id).length
                  return (
                    <div className="op-load" key={id ?? 'empty'}>
                      <span>
                        {owner(id)}
                        <b>{count}</b>
                      </span>
                      <meter min={0} max={tasks.length || 1} value={count} />
                    </div>
                  )
                },
              )}
              <button onClick={() => go('tablero')}>Abrir tablero <ArrowUpRight size={16} /></button>
              <button onClick={() => go('custodia')}>
                Verificar inventario <ArrowUpRight size={16} />
              </button>
              <p>
                Los plazos sin hora usan las 18:00 de la fecha límite. Un equipo
                puede tener varias tareas.
              </p>
            </aside>
          )}
        </div>
      </div>
    </main>
  )
}
