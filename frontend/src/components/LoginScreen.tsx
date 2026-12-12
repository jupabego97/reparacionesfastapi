import { useState } from 'react'
import { useAuth } from '../contexts/AuthContext'

export default function LoginScreen() {
  const { login } = useAuth()
  const [busy, setBusy] = useState(false)
  const [visible, setVisible] = useState(false)
  const [error, setError] = useState('')
  return <main className="nano-entry">
    <section>
      <div className="nano-brand">
        <svg width="42" height="42" viewBox="0 0 42 42" aria-hidden="true">
          <rect width="42" height="42" rx="13" fill="#11433f"/>
          <path d="M11 30V12h4l12 18h4V12" stroke="#97f4d9" strokeWidth="4" strokeLinejoin="round" fill="none"/>
        </svg>
        Nanotronics
      </div>
      <small>SERVICIO TÉCNICO  /  V2</small>
      <h1>Tu taller</h1>
      <p>Ingresa con tu cuenta de Nanotronics.</p>
      <form onSubmit={async e => {
        e.preventDefault()
        const fields = new FormData(e.currentTarget)
        setBusy(true)
        setError('')
        try {
          await login(String(fields.get('user')).trim(),String(fields.get('password')))
        } catch (err) {
          setError(err instanceof Error ? err.message : 'No se pudo iniciar sesión')
        } finally {
          setBusy(false)
        }
      }}>
        <label>Usuario<input name="user" required autoComplete="username" autoCapitalize="none" /></label>
        <label htmlFor="clave">Contraseña</label>
        <div className="nano-key">
          <input id="clave" name="password" required type={visible?'text':'password'} autoComplete="current-password" />
          <button type="button" aria-pressed={visible} onClick={()=>setVisible(!visible)}>{visible?'Ocultar':'Mostrar'}</button>
        </div>
        {error && <p role="alert">{error}</p>}
        <button className="nano-enter" disabled={busy}>{busy?'Ingresando…':'Entrar al taller'} <span>→</span></button>
      </form>
      <footer>Base compartida · Los cambios se reflejan en la operación real.</footer>
    </section>
  </main>
}
