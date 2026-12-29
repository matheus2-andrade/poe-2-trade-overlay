import { useId, useRef } from 'react'

interface Props {
  /** Botão que abre a pergunta. */
  trigger: React.ComponentProps<'button'>
  /** "Apagar este lote?" */
  question: string
  /** O que se perde e o que continua. */
  effect?: string
  /** O que o botão vermelho faz: "Apagar lote". */
  action: string
  onConfirm: () => void
}

/** Pergunta antes de apagar, num quadro preso ao botão que a abriu. Esc ou um clique fora cancela. */
export function Confirm({ trigger, question, effect, action, onConfirm }: Props): React.JSX.Element {
  const id = useId()
  const box = useRef<HTMLDivElement>(null)
  const cancel = useRef<HTMLButtonElement>(null)
  const anchor = `--${id.replace(/[^\w-]/g, '')}`
  return (
    <>
      <button type="button" {...trigger} style={{ anchorName: anchor } as React.CSSProperties} aria-haspopup="dialog" popoverTarget={id} />
      <div
        ref={box}
        id={id}
        popover="auto"
        className="confirm"
        role="alertdialog"
        aria-labelledby={`${id}-q`}
        aria-describedby={effect && `${id}-e`}
        style={{ positionAnchor: anchor } as React.CSSProperties}
        onToggle={(e) => e.newState === 'open' && cancel.current?.focus()}
      >
        <b id={`${id}-q`}>{question}</b>
        {effect && <p id={`${id}-e`}>{effect}</p>}
        <div>
          <button ref={cancel} type="button" className="ghost small" onClick={() => box.current?.hidePopover()}>
            Cancelar
          </button>
          <button
            type="button"
            className="danger small"
            onClick={() => {
              box.current?.hidePopover()
              onConfirm()
            }}
          >
            {action}
          </button>
        </div>
      </div>
    </>
  )
}

const Cross = (
  <svg viewBox="0 0 20 20" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" aria-hidden="true">
    <path d="M5.5 5.5l9 9M14.5 5.5l-9 9" />
  </svg>
)

/** O × que tira uma linha da lista. Com `ask`, pergunta antes; `effect` diz o que muda. */
export function Remove({ label, ask, effect, onClick }: { label: string; ask?: boolean; effect?: string; onClick: () => void }): React.JSX.Element {
  const button = { className: 'icon', 'aria-label': `Remover ${label || 'linha vazia'}`, title: 'Remover', children: Cross }
  if (!ask) return <button type="button" {...button} onClick={onClick} />
  return <Confirm trigger={button} question={label ? `Remover ${label}?` : 'Remover esta linha?'} effect={effect} action="Remover" onConfirm={onClick} />
}
