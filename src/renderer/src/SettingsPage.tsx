import { useEffect, useState } from 'react'
import { hotkeyOwner } from '../../shared/quick'
import type { League, Settings } from '../../shared/types'
import { Hotkey } from './Quick'

interface Props {
  settings: Settings
  leagues: League[]
  save: (patch: Partial<Settings>) => Promise<void>
}

export function SettingsPage({ settings, leagues, save }: Props): React.JSX.Element {
  return (
    <div className="page settings">
      <p className="hint">As mudanças são salvas quando você sai do campo ou aperta Enter.</p>
      <section>
        <h2>Geral</h2>
        <div className="rows">
          <Row label="Abrir na inicialização" help="O Vaalet abre junto com o Windows e fica ao lado do relógio, sem mostrar a janela.">
            {(id) => <input id={id} type="checkbox" checked={settings.openAtLogin} onChange={(e) => void save({ openAtLogin: e.target.checked })} />}
          </Row>
        </div>
      </section>
      <section>
        <h2>Atalhos</h2>
        <div className="rows">
          <Row label="Letra dos preços" help={`Ctrl+${settings.priceKey} no item e Ctrl+Shift+${settings.priceKey} na tela aberta.`}>
            {(id) => <Field id={id} letter value={settings.priceKey} commit={(v) => save({ priceKey: v })} />}
          </Row>
          <Row label="Letra do começo e fim de mapa" help={`Ctrl+Shift+${settings.mapKey}. Precisa ser diferente da letra dos preços.`}>
            {(id) => <Field id={id} letter value={settings.mapKey} commit={(v) => save({ mapKey: v })} />}
          </Row>
          <Row label="Esconder os preços" help="Some com eles na hora, como o Esc. Pode ser uma tecla só, e ela continua fazendo o que já faz no jogo.">
            {(id) => (
              <Hotkey
                id={id}
                single
                label="esconder os preços"
                value={settings.hideKey}
                commit={(hideKey) => void save({ hideKey })}
                owner={(k) => hotkeyOwner(k, settings, settings.quick)}
              />
            )}
          </Row>
          <Row label="Tempo do preço na tela" help="De 2 a 60 segundos. As leituras de tela inteira ficam o dobro, com mínimo de 12.">
            {(id) => <Field id={id} type="number" unit="s" value={String(settings.popupSeconds)} commit={(v) => save({ popupSeconds: Number(v) })} />}
          </Row>
        </div>
      </section>
      <section>
        <h2>Preços</h2>
        <div className="rows">
          <Row label="Liga">
            {(id) => (
              <select id={id} value={settings.league} onChange={(e) => void save({ league: e.target.value })}>
                <option value="auto">Automática (liga atual)</option>
                {leagues.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.name}
                  </option>
                ))}
              </select>
            )}
          </Row>
          <Row label="Atualizar a cada" help="Mínimo de 30 minutos.">
            {(id) => <Field id={id} type="number" unit="min" value={String(settings.refreshMinutes)} commit={(v) => save({ refreshMinutes: Number(v) })} />}
          </Row>
          <Row label="Contato para o poe.ninja" help="Opcional. Vai junto nos pedidos de preço, como o site pede.">
            {(id) => <Field id={id} placeholder="ex.: seu Discord ou e-mail" value={settings.contact} commit={(v) => save({ contact: v })} />}
          </Row>
          <Row label="Mostrar a dica de crafting" help={`Seção do Ctrl+${settings.priceKey} em itens raros e mágicos: diz quando não compensa pôr mais um mod, com orb ou essência. Ligada, faz até 7 buscas a mais no trade por item.`}>
            {(id) => <input id={id} type="checkbox" checked={settings.showCraft} onChange={(e) => void save({ showCraft: e.target.checked })} />}
          </Row>
        </div>
      </section>
    </div>
  )
}

export function Row(p: { label: string; help?: string; children: (id: string) => React.JSX.Element }): React.JSX.Element {
  const id = `cfg-${p.label.replace(/\W+/g, '-').toLowerCase()}`
  return (
    <div className="row">
      <div>
        <label htmlFor={id}>{p.label}</label>
        {p.help && <p>{p.help}</p>}
      </div>
      {p.children(id)}
    </div>
  )
}

interface FieldProps {
  id: string
  value: string
  commit: (value: string) => Promise<void>
  type?: 'text' | 'number' | 'color'
  /** Aceita uma única letra, trocada ao digitar outra por cima. */
  letter?: boolean
  unit?: string
  placeholder?: string
}

/** Campo que salva ao sair ou com Enter e volta a mostrar o valor que ficou valendo. */
export function Field({ id, value, commit, type = 'text', letter, unit, placeholder }: FieldProps): React.JSX.Element {
  const [draft, setDraft] = useState<string | null>(null)
  const [saved, setSaved] = useState(false)
  useEffect(() => {
    if (!saved) return
    const t = setTimeout(() => setSaved(false), 2000)
    return () => clearTimeout(t)
  }, [saved])

  const done = async (): Promise<void> => {
    if (draft === null) return
    const changed = draft !== value && !(letter && !draft)
    if (changed) await commit(draft)
    setDraft(null)
    setSaved(changed)
  }
  return (
    <span className="field">
      <span className="saved" role="status">
        {saved && 'Salvo'}
      </span>
      <input
        id={id}
        type={type}
        className={letter ? 'letter' : undefined}
        placeholder={placeholder}
        value={draft ?? value}
        onFocus={(e) => letter && e.target.select()}
        onChange={(e) => {
          if (!letter) return setDraft(e.target.value)
          // Fica com a letra nova, digitada antes ou depois da que já estava lá.
          const typed = [...e.target.value.toUpperCase()].filter((c) => /[A-Z]/.test(c))
          setDraft(typed.find((c) => c !== (draft ?? value)) ?? typed[0] ?? '')
        }}
        onBlur={() => void done()}
        onKeyDown={(e) => e.key === 'Enter' && void done()}
      />
      {unit && <span className="unit">{unit}</span>}
    </span>
  )
}
