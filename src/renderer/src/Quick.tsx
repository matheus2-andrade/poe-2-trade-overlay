import { useRef, useState } from 'react'
import { hotkeyFromPress, hotkeyOwner, ITEM_ACTIONS, MAX_SEARCH, type ItemAction, type QuickSettings } from '../../shared/quick'
import type { Settings } from '../../shared/types'
import { Keys } from './Commands'

interface Props {
  settings: Settings
  save: (patch: Partial<Settings>) => Promise<void>
}

const without = <T,>(list: T[], i: number): T[] => list.filter((_, n) => n !== i)
const replace = <T,>(list: T[], i: number, patch: Partial<T>): T[] => list.map((e, n) => (n === i ? { ...e, ...patch } : e))

/** Atalhos que o próprio jogador monta. */
export function Quick({ settings, save }: Props): React.JSX.Element {
  const quick = settings.quick
  const set = (patch: Partial<QuickSettings>): void => void save({ quick: { ...quick, ...patch } })
  const hotkey = (label: string, value: string, commit: (hotkey: string) => void): React.JSX.Element => (
    <Hotkey label={label} value={value} commit={commit} owner={(k) => hotkeyOwner(k, settings, quick)} />
  )
  return (
    <div className="page quick">
      <p className="hint">Funcionam só com o Path of Exile 2 na frente. Cada aperto faz uma única ação no jogo, como a GGG exige.</p>

      <section>
        <h2>Comandos de chat</h2>
        <p className="hint">Abre o chat, cola o texto e envia. Use com o chat fechado, para não enviar o que estava escrito nele.</p>
        {quick.chat.map((c, i) => (
          <div className="quick-row" key={i}>
            <Text label="Comando" placeholder="/hideout" value={c.text} max={200} commit={(text) => set({ chat: replace(quick.chat, i, { text }) })} />
            {hotkey(c.text || 'comando novo', c.hotkey, (h) => set({ chat: replace(quick.chat, i, { hotkey: h }) }))}
            <Remove label={c.text} ask={!!(c.text || c.hotkey)} onClick={() => set({ chat: without(quick.chat, i) })} />
          </div>
        ))}
        <button className="ghost small" onClick={() => set({ chat: [...quick.chat, { text: '', hotkey: '' }] })}>
          Adicionar comando
        </button>
      </section>

      <section>
        <h2>Buscas no baú</h2>
        <p className="hint">
          Com o baú ou um vendedor aberto, cola o texto no campo de busca. O <a href="https://poe2.re" target="_blank" rel="noreferrer">poe2.re</a> monta textos
          prontos, mas confira se funcionam com o jogo em português.
        </p>
        {quick.searches.map((s, i) => (
          <div className="quick-row search" key={i}>
            <Text label="Nome da busca" placeholder="Nome" value={s.name} max={60} commit={(name) => set({ searches: replace(quick.searches, i, { name }) })} />
            <Text label="Texto da busca" placeholder="Texto que vai para o jogo" value={s.text} max={MAX_SEARCH} commit={(text) => set({ searches: replace(quick.searches, i, { text }) })} />
            {hotkey(s.name || s.text || 'busca nova', s.hotkey, (h) => set({ searches: replace(quick.searches, i, { hotkey: h }) }))}
            <Remove label={s.name || s.text} ask={!!(s.name || s.text || s.hotkey)} onClick={() => set({ searches: without(quick.searches, i) })} />
          </div>
        ))}
        <button className="ghost small" onClick={() => set({ searches: [...quick.searches, { name: '', text: '', hotkey: '' }] })}>
          Adicionar busca
        </button>
      </section>

      <section>
        <h2>Item sob o mouse</h2>
        {(Object.keys(ITEM_ACTIONS) as ItemAction[]).map((a) => (
          <div className="quick-row" key={a}>
            <span>{ITEM_ACTIONS[a]}</span>
            {hotkey(ITEM_ACTIONS[a], quick.item[a], (h) => set({ item: { ...quick.item, [a]: h } }))}
          </div>
        ))}
      </section>
    </div>
  )
}

/** Tira uma linha da lista. Com `ask`, a pergunta cobre o fim da própria linha. */
export function Remove({ label, ask, onClick }: { label: string; ask?: boolean; onClick: () => void }): React.JSX.Element {
  const [asking, setAsking] = useState(false)
  const button = useRef<HTMLButtonElement>(null)
  const cancel = (): void => {
    setAsking(false)
    button.current?.focus()
  }
  return (
    <>
      <button ref={button} type="button" className="ghost small" aria-label={`Remover ${label || 'linha vazia'}`} onClick={() => (ask ? setAsking(true) : onClick())}>
        ✕
      </button>
      {asking && (
        <div className="remove-ask" role="group" aria-label={`Remover ${label}?`} onKeyDown={(e) => e.key === 'Escape' && cancel()}>
          <span>Remover{label && ` ${label}`}?</span>
          <button
            type="button"
            className="danger small"
            onClick={() => {
              setAsking(false)
              onClick()
            }}
          >
            Remover
          </button>
          <button type="button" className="ghost small" autoFocus onClick={cancel}>
            Cancelar
          </button>
        </div>
      )}
    </>
  )
}

/** Salva ao sair do campo ou com Enter. */
export function Text(p: { id?: string; label: string; value: string; placeholder: string; max: number; commit: (v: string) => void }): React.JSX.Element {
  const [draft, setDraft] = useState<string | null>(null)
  const done = (): void => {
    if (draft !== null && draft !== p.value) p.commit(draft)
    setDraft(null)
  }
  return (
    <input
      id={p.id}
      aria-label={p.label}
      placeholder={p.placeholder}
      maxLength={p.max}
      spellCheck={false}
      value={draft ?? p.value}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={done}
      onKeyDown={(e) => e.key === 'Enter' && done()}
    />
  )
}

/** Clique e aperte o atalho. Apagar tira o atalho; Esc desiste. */
export function Hotkey(p: { label: string; value: string; commit: (hotkey: string) => void; owner: (hotkey: string) => string | null }): React.JSX.Element {
  const [reading, setReading] = useState(false)
  const [problem, setProblem] = useState('')
  const onKeyDown = (e: React.KeyboardEvent): void => {
    if (!reading || e.key === 'Tab') return
    e.preventDefault()
    if (e.key === 'Escape') return setReading(false)
    if (e.key === 'Backspace' || e.key === 'Delete') {
      setReading(false)
      return p.commit('')
    }
    if (['Control', 'Shift', 'Alt', 'AltGraph', 'Meta'].includes(e.key)) return
    const hotkey = hotkeyFromPress({ code: e.code, ctrlKey: e.ctrlKey, shiftKey: e.shiftKey, altKey: e.altKey })
    if (!hotkey) return setProblem('Use F1 a F12, ou Ctrl ou Alt com letra ou número.')
    const owner = hotkey === p.value ? null : p.owner(hotkey)
    if (owner) return setProblem(`${hotkey} já é de ${owner}.`)
    setReading(false)
    setProblem('')
    p.commit(hotkey)
  }
  return (
    <span className="hotkey">
      <button
        className="ghost"
        aria-label={`Atalho de ${p.label}: ${p.value || 'nenhum'}`}
        onClick={() => {
          setReading(true)
          setProblem('')
        }}
        onKeyDown={onKeyDown}
        onBlur={() => {
          setReading(false)
          setProblem('')
        }}
      >
        {reading ? 'Aperte o atalho…' : p.value ? <Keys keys={p.value.split('+')} /> : <span className="dim">Sem atalho</span>}
      </button>
      {reading && (
        <small role="status" className={problem ? 'loss' : 'dim'}>
          {problem || 'Backspace tira, Esc cancela'}
        </small>
      )}
    </span>
  )
}
