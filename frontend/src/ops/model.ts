export const phases: Record<string, string> = {
  recibido: 'Recibido',
  diagnostico: 'Diagnóstico',
  aprobacion: 'Autorización',
  repuesto: 'Espera repuesto',
  reparacion: 'En reparación',
  calidad: 'Control de calidad',
  entrega: 'Para entregar',
  devolucion: 'Por devolver',
  entregado: 'Entregado',
  devuelto: 'Devuelto sin reparar',
}
export type Attention = {
  rank: number
  reasons: string[]
  orphan: boolean
  escalated: boolean
  idle: boolean
}
export type Task = {
  attention?: Attention
  id: string
  task: string
  due: string
  owner: number
  done?: string
}
export type Order = {
  attention?: Attention
  manual?: boolean
  activity?: string
  taskId?: string
  id: number
  name: string
  phone: string
  problem: string
  equipment: string
  phase: string
  status: string
  decision: string
  priority: string
  blocked?: string
  technician?: string
  deadline: string
  start: string
  closed?: string
  location?: string
  accessories?: string
  verified?: string
  due: string
  task: string
  owner: number | null
  tasks?: Task[]
  since?: string
  contact?: string
  contactNote?: string
  origin?: number
  expires?: string
  parts: { nombre: string; cantidad: number }[]
  version: number
  fileVersion: number
  next: string[]
  quality?: { at: string; by: string; note: string }
  amount: number | null
  cost: number
  minutes: number
  paid: number | null
  quote: number
  client?: number
  device?: number
}
export type Report = {
  rows: Order[]
  now: string
  start: string
  locations: string[]
  admin: boolean
}
export const cop = (n: number) =>
  n.toLocaleString('es-CO', {
    style: 'currency',
    currency: 'COP',
    maximumFractionDigits: 0,
  })
export const dateText = (s?: string) =>
  s
    ? new Date(s + '-05:00').toLocaleString('es-CO', {
        timeZone: 'America/Bogota',
        day: 'numeric',
        month: 'short',
        hour: '2-digit',
        minute: '2-digit',
      })
    : 'Sin plazo'
export const pending = (r: Order) => (r.tasks || []).filter((t) => !t.done)
export const queue = (rows: Order[]) =>
  rows
    .flatMap((r) => [
      r,
      ...pending(r).map((t) => ({
        ...r,
        taskId: t.id,
        attention: t.attention,
        task: t.task,
        owner: t.owner,
        due: t.due,
      })),
    ])
    .sort((a, b) => (a.attention?.rank ?? 4) - (b.attention?.rank ?? 4)
      || (a.due || '').localeCompare(b.due || '') || a.id - b.id)
export const keyText = (text: string) =>
  text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
export function totals(rows: Order[]) {
  const measured = rows.filter((x) => x.amount != null && x.fileVersion > 0)
  const amount = measured.reduce((s, x) => s + (x.amount ?? 0), 0)
  const costs = measured.reduce((s, x) => s + x.cost, 0)
  const withTime = measured.filter((x) => x.minutes > 0)
  const hours = withTime.reduce((s, x) => s + x.minutes, 0) / 60
  return {
    amount,
    costs,
    margin: amount - costs,
    count: measured.length,
    perHour: hours
      ? withTime.reduce((s, x) => s + (x.amount ?? 0) - x.cost, 0) / hours
      : null,
    balance: measured.reduce(
      (s, x) =>
        s + (x.paid == null ? 0 : Math.max(0, (x.amount ?? 0) - x.paid)),
      0,
    ),
    unknown: measured.filter((x) => x.paid == null).length,
  }
}

export function matchesOrder(row: Order, query: string) {
  const key = keyText(query.trim().replace(/^#/, ''))
  if (!key) return true
  const digits = key.replace(/\D/g, '')
  if (digits.length >= 5 && /^[+()\d .-]+$/.test(key)
    && row.phone?.replace(/\D/g, '').includes(digits)) return true
  return keyText([row.id, row.name, row.equipment, row.problem, row.location,
    row.task, ...pending(row).map(t => t.task)].join(' ')).includes(key)
}
