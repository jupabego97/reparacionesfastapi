import { useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { API_BASE, workshop, type TarjetaDetail } from '../api/client'
import { toWhatsAppUrl } from '../utils/whatsappUrl'
import './workshop.css'

type Part = { nombre: string; cantidad: number; costo: number }
type Sheet = {
  transporte:number; insumos:number; minutos:number; pagado:number|null; marca: string; modelo: string; serial: string; ingreso: string; entrega: string
  propuesta: string; precio: number; mano_obra: number; garantia: number
  origen: number | null; repuestos: Part[]; factura: string
}
type Visit = { id: number; fecha: string; problema: string; estado: string }
type RecordData = {
  ficha: Sheet; decision: string; revision: number; garantia_hasta: string | null
  historial: { equipo: Visit[]; cliente: Visit[] }
}
const money = (value: number) => value.toLocaleString('es-CO', { style: 'currency', currency: 'COP', maximumFractionDigits: 0 })
const errorText = (e: unknown) => e instanceof Error ? e.message : 'No se pudo completar la operación'
const labels: Record<string,string> = { ingresado:'Recibido', diagnosticada:'En diagnóstico', para_entregar:'Listo para recoger', listos:'Entregado' }

export function Capacity() {
  const {data} = useQuery({queryKey:['carga-v2'], queryFn:()=>workshop<{nombre:string;activas:number}[]>('carga'), refetchInterval:60000})
  return <details className="nano-capacity"><summary>Carga del taller</summary>
    {data?.map((u,i)=><span key={i}>{u.nombre} <b>{u.activas}</b></span>)}
  </details>
}

export default function Workshop({card,dirty}:{card:TarjetaDetail;dirty:(v:boolean)=>void}) {
  const cache = useQueryClient()
  const path = 'orden/' + card.id
  const query = useQuery({queryKey:['ficha',card.id],queryFn:()=>workshop<RecordData>(path),refetchInterval:30000})
  const [edit,setEdit] = useState<RecordData>()
  const [busy,setBusy] = useState(false)
  const [message,setMessage] = useState('')
  const [link,setLink] = useState('')
  const [print,setPrint] = useState('')
  const record = edit ?? query.data
  if(!record) return <p role="status">{query.isError ? errorText(query.error) : 'Abriendo expediente…'}</p>
  const f = record.ficha
  const change = (patch:Partial<Sheet>) => {
    dirty(true)
    setEdit({...record,ficha:{...f,...patch}})
    setMessage('')
    setLink('')
  }
  const parts = f.repuestos.reduce((sum,p)=>sum+p.cantidad*p.costo,0)
  const total = card.costo_final ?? f.precio
  const whatsapp = toWhatsAppUrl(card.whatsapp, 'Nanotronics · Consulta tu orden #' + card.id + ' y revisa la cotización aquí: ' + link)
  const run = async (action:string) => {
    if (action === 'diagnostico' && !confirm('Se enviarán a Gemini la marca, el modelo, los síntomas y hasta cinco problemas anteriores. Verifica que las descripciones no contengan datos personales. ¿Continuar?')) return
    if (action === 'enlace' && !confirm('El nuevo enlace reemplaza al anterior. Quien lo tenga podrá responder la cotización pendiente durante siete días. ¿Continuar?')) return
    setBusy(true)
    setMessage('')
    try {
      if(action==='guardar') {
        await workshop(path,{revision:record.revision,ficha:f})
        await query.refetch()
        dirty(false)
        setEdit(undefined)
        setMessage('Expediente guardado')
      } else {
        const res = await workshop<{token?:string;mensaje?:string}>(path+'/'+action,{revision:record.revision})
        if(action==='enlace'||action==='revocar') {
          setLink(res.token ? location.origin+'/#/seguimiento/'+res.token : '')
          await query.refetch()
        }
        setMessage(res.mensaje ?? (res.token ? 'Enlace válido durante 7 días. Sustituye cualquier enlace anterior.' : 'Enlace revocado'))
      }
      void cache.invalidateQueries({queryKey:['ops']})
      void cache.invalidateQueries({queryKey:['ops-order',card.id]})
    } catch(e) {setMessage(errorText(e))}
    finally {setBusy(false)}
  }
  const field = (name:Exclude<keyof Sheet,'repuestos'>,label:string,num=false) =>
    <label>{label}<input value={f[name]??''} type={num?'number':'text'} min={0}
      onChange={e=>change({[name]:num?((name==='origen'||name==='pagado')&&!e.target.value?null:Number(e.target.value)):e.target.value})}/></label>
  return <div className="nano-work">
    <div className="nano-hero">
      <small>EXPEDIENTE · #{card.id}</small><h3>{[f.marca,f.modelo].join(' ').trim()||'Identifica el equipo'}</h3>
      <span>{card.nombre_propietario} · {card.asignado_nombre||'Sin asignar'}</span>
      <strong>Cotización {record.decision}</strong>
    </div>
    {edit && record.revision !== query.data?.revision && <p role="alert">Otra persona cambió la ficha. Conserva una copia de tus cambios antes de descartar.</p>}
    <fieldset disabled={busy}>
      <section><h4>Equipo y recepción</h4>
        <p>Los cambios de esta pestaña se guardan con «Guardar expediente».</p>
        <div className="nano-fields">{field('marca','Marca')}{field('modelo','Modelo')}{field('serial','Número de serie')}</div>
        <label>Estado, accesorios y daños visibles<textarea value={f.ingreso} onChange={e=>change({ingreso:e.target.value})}/></label>
        {(['equipo','cliente'] as const).map(k=><details key={k}><summary>Historial por {k==='cliente'?'teléfono':'serie'} · {record.historial[k].length}</summary>
          {record.historial[k].map(v=><p key={v.id}>#{v.id} · {v.fecha} · {v.problema} · {labels[v.estado]??v.estado}</p>)}
        </details>)}
        <button disabled={!!edit} onClick={()=>void run('diagnostico')}>Consultar a Gemini con síntomas e historial</button>
      </section>
      <section><h4>Propuesta al cliente</h4>
        <label>Alcance del servicio<textarea value={f.propuesta} onChange={e=>change({propuesta:e.target.value})}/></label>
        <div className="nano-fields">{field('precio','Total COP',true)}{field('garantia','Garantía en días',true)}{field('origen','Orden en garantía',true)}</div>
        {record.garantia_hasta && <p>Garantía hasta {record.garantia_hasta}</p>}
        <button disabled={!!edit} onClick={()=>void run('enlace')}>Generar enlace privado</button>
        <button disabled={!!edit} onClick={()=>void run('revocar')}>Revocar</button>
        {link && <div><input readOnly value={link} onFocus={e=>e.target.select()} aria-label="Enlace de seguimiento"/>
          {whatsapp && <a href={whatsapp} target="_blank" rel="noreferrer">Abrir WhatsApp con el enlace ↗</a>}</div>}
      </section>
      <section><h4>Costos internos</h4>
        {f.repuestos.map((p,i)=><div key={i} className="nano-fields">
          {(['nombre','cantidad','costo'] as const).map(k=><label key={k}>{k==='nombre'?'Repuesto':k==='cantidad'?'Unidades':'Costo unitario'}
            <input type={k==='nombre'?'text':'number'} min={0} value={p[k]} onChange={e=>change({repuestos:f.repuestos.map((v,j)=>j===i?{...v,[k]:k==='nombre'?e.target.value:Number(e.target.value)}:v)})}/></label>)}
          <button onClick={()=>change({repuestos:f.repuestos.filter((_,j)=>j!==i)})}>Quitar</button>
        </div>)}
        <button onClick={()=>change({repuestos:[...f.repuestos,{nombre:'',cantidad:1,costo:0}]})}>＋ Repuesto</button>
        {field('mano_obra','Costo de mano de obra',true)}
        <div className="nano-fields">{field('transporte','Transporte',true)}{field('insumos','Insumos',true)}{field('minutos','Minutos de trabajo',true)}{field('pagado','Abonos recibidos',true)}</div>
        <p>{card.costo_final==null?'Contribución estimada':'Contribución sobre valor final'} <b>{money(total-parts-f.mano_obra-f.insumos-f.transporte)}</b> · Antes de gastos generales</p>
        {field('factura','Referencia de factura Alegra')}
      </section>
      <section><h4>Entrega y soportes</h4>
        <label>Pruebas realizadas y conformidad<textarea value={f.entrega} onChange={e=>change({entrega:e.target.value})}/></label>
        {['recepción','entrega'].map(k=><button key={k} disabled={!!edit} onClick={()=>{setPrint(k);setTimeout(()=>window.print(),100)}}>Acta de {k}</button>)}
      </section>
    </fieldset>
    {message&&<p role="status" className="nano-result">{message}</p>}
    {edit&&<footer><button disabled={busy} onClick={()=>{dirty(false);setEdit(undefined)}}>Descartar</button><button className="primary" disabled={busy} onClick={()=>void run('guardar')}>Guardar expediente</button></footer>}
    {print&&<article className="nano-print"><h1>Nanotronics · Acta de {print}</h1>
      <p>Orden #{card.id} · {new Date().toLocaleDateString('es-CO')}</p><p>{card.nombre_propietario} · {card.whatsapp}</p>
      <h2>{f.marca} {f.modelo} · Serie {f.serial}</h2><p>{card.problema}</p><p>{f.ingreso}</p>
      {print==='entrega'&&<><p>{f.entrega}</p><p>Valor final {card.costo_final==null?'pendiente':money(card.costo_final)} · Garantía {f.garantia} días</p></>}
      <p>Firma cliente _____________________     Firma técnico _____________________</p></article>}
  </div>
}

type PublicData = Pick<RecordData,'revision'|'decision'> & {id:number;estado:string;equipo:string;precio:number;propuesta:string;garantia:number}
export function Tracking({token}:{token:string}){
  const url=API_BASE+'/api/v2/estado/'+encodeURIComponent(token)
  const [error,setError]=useState('')
  const [busy,setBusy]=useState(false)
  const {data,isError,refetch}=useQuery<PublicData>({queryKey:['tracking',token],retry:false,queryFn:async()=>{
    const res=await fetch(url,{cache:'no-store'})
    if(!res.ok)throw Error()
    return res.json()
  }})
  const decide=async(decision:string)=>{
    if(!confirm('¿Confirmas que dejas la cotización '+decision+'?'))return
    setBusy(true)
    try{
      const res=await fetch(url,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({revision:data?.revision,decision})})
      if(!res.ok)throw Error()
      setError('')
    }catch{setError('No se pudo registrar la respuesta. Verifica el estado actualizado.')}
    finally{await refetch();setBusy(false)}
  }
  return <main className="nano-public nano-work"><div className="nano-hero"><small>NANOTRONICS · SERVICIO TÉCNICO</small>
    <h1>{data?'Orden #'+data.id:isError?'Enlace no disponible':'Consultando…'}</h1>
    {data&&<p>{data.equipo} · {labels[data.estado]||data.estado}</p>}</div>
    {data?.propuesta&&<section><h4>Cotización {data.decision}</h4><p>{data.propuesta}</p><h2>{money(data.precio)}</h2>
      <p>Garantía ofrecida · {data.garantia} días</p>
      {data.decision==='pendiente'&&<><button className="primary" disabled={busy} onClick={()=>void decide('aprobada')}>Aprobar</button>
        <button disabled={busy} onClick={()=>void decide('rechazada')}>Rechazar</button></>}</section>}
    <p role="status">{error}</p></main>
}
