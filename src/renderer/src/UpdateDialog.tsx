import { useEffect, useRef } from 'react'
import type { UpdateState } from '../../shared/types'

type Ready = Extract<UpdateState, { state: 'ready' }>

export function UpdateDialog({ update, installed, onPostpone }: { update: Ready; installed: string; onPostpone: () => void }): React.JSX.Element {
  const ref = useRef<HTMLDialogElement>(null)
  const go = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    // O dialog nativo prende o foco e deixa o resto da janela inativo.
    if (!ref.current?.open) ref.current?.showModal()
    go.current?.focus()
  }, [])
  return (
    <dialog
      ref={ref}
      className="update-dialog"
      aria-labelledby="update-title"
      onCancel={(e) => {
        e.preventDefault()
        onPostpone()
      }}
    >
      <header>
        <h2 id="update-title">Nova versão do Vaalet</h2>
        <p>
          {installed} → <b>{update.version}</b>
        </p>
      </header>
      {update.notes.length > 0 && (
        <div className="update-notes" tabIndex={0} role="region" aria-label="O que mudou">
          {update.notes.map((n) => (
            <section key={n.version}>
              {update.notes.length > 1 && <h3>Versão {n.version}</h3>}
              <ul>
                {n.items.map((i, k) => (
                  <li key={k}>
                    {i.title && <b>{i.title}</b>}
                    {i.text}
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      )}
      <footer>
        <p>O Vaalet fecha, se atualiza e abre de novo sozinho.</p>
        <button className="ghost" onClick={onPostpone}>
          Adiar para amanhã
        </button>
        <button ref={go} onClick={() => void window.overlay.installUpdate()}>
          Atualizar agora
        </button>
      </footer>
    </dialog>
  )
}
