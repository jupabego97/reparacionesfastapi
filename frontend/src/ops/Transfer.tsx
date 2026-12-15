import { useState } from 'react'
import type { UserInfo } from '../api/client'

type Props = {
  people: UserInfo[]
  owner: number | null
  taskId?: string
  onCancel: () => void
  send: (action: string, fields: Record<string, unknown>) => Promise<boolean>
}

export default function Transfer({ people, owner, taskId = '', send, onCancel }: Props) {
  const [editing, setEditing] = useState(false)
  const candidates = people.filter(u => u.is_active && u.id !== owner)
  if (!candidates.length) return null
  if (!editing) return <button type="button" onClick={() => setEditing(true)}>
    {owner ? 'Reasignar' : 'Asignar responsable'}
  </button>
  return <form data-draft={'reasignar-' + taskId} className="nano-transfer" onSubmit={async e => {
    e.preventDefault()
    const data = new FormData(e.currentTarget)
    if (await send('reasignar', {owner: Number(data.get('recipient')), value: taskId, note: data.get('reason')})) {
      setEditing(false)
    }
  }}>
    <label>Nuevo responsable
      <select required name="recipient" defaultValue="">
        <option value="">Seleccionar</option>
        {candidates.map(u => <option key={u.id} value={u.id}>{u.full_name || u.username}</option>)}
      </select>
    </label>
    <label>Motivo del cambio<input required name="reason" maxLength={500}/></label>
    <small>Se conserva el plazo y queda registro en la bitácora.</small>
    <button className="op-primary">Confirmar asignación</button>
    <button type="button" onClick={() => { setEditing(false); onCancel() }}>Cancelar</button>
  </form>
}
