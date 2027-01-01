import { useEffect, useState } from 'react'
import { FILTER_FILE, type FilterSettings, type FilterState, type FilterTier, type HideLevel, type SoundLevel } from '../../shared/lootFilter'
import { normKey } from '../../shared/tradeData'
import type { Settings } from '../../shared/types'
import { fmtWhen } from './format'
import { Row } from './SettingsPage'

const HIDE: Record<HideLevel, { name: string; help: string }> = {
  soft: { name: 'Pouco', help: 'Mostra quase tudo. Bom para a campanha e os primeiros mapas.' },
  semi: { name: 'Médio', help: 'Some com os equipamentos comuns que quase nunca servem.' },
  very: { name: 'Muito', help: 'Some com a maior parte dos equipamentos e das moedas baratas.' },
  uber: { name: 'Só o que vale', help: 'Para quem já tem tudo: fica só o que costuma valer bem.' }
}
const SOUND: Record<SoundLevel, string> = { div: '1 Divine', high: '5 Caos', caos: '1 Caos', none: 'Sem som' }

interface Props {
  settings: Settings
  names: Record<string, string> | null
  save: (patch: Partial<Settings>) => Promise<void>
}

export function LootFilterPage({ settings, names, save }: Props): React.JSX.Element {
  const [state, setState] = useState<FilterState | null>(null)
  const [working, setWorking] = useState(false)
  useEffect(() => {
    void window.overlay.getFilter().then(setState)
    return window.overlay.onFilter(setState)
  }, [])

  const f = settings.filter
  const set = (patch: Partial<FilterSettings>): void => void save({ filter: { ...f, ...patch } })
  const create = async (): Promise<void> => {
    setWorking(true)
    setState(await window.overlay.createFilter())
    setWorking(false)
  }
  const ready = state?.file === 'ready'
  const blocked = state?.file === 'foreign' || state?.file === 'no-game'

  return (
    <div className="page loot">
      <p className="hint">Destaca no chão o que vale mais hoje. O resto segue o filtro do NeverSink, que já vem no app. Os seus outros filtros não mudam.</p>
      <section>
        <div className="rows">
          <Row label={ready ? 'Filtro criado' : 'Criar o filtro'} help={fileHelp(state)}>
            {(id) => (
              <span className="field">
                {state && state.file !== 'no-game' && (
                  <button className="ghost" onClick={() => void window.overlay.openFilterFolder()}>
                    Abrir a pasta
                  </button>
                )}
                <button id={id} className={ready ? 'ghost' : undefined} disabled={!state || blocked || working || !state.tiers.length} onClick={() => void create()}>
                  {ready ? 'Gravar de novo' : 'Criar o filtro'}
                </button>
              </span>
            )}
          </Row>
          {state?.error && (
            <p className="row loss" role="alert">
              Não deu para gravar o filtro: {state.error}
            </p>
          )}
          <Row label="Atualizar com os preços novos" help="Regrava o arquivo a cada coleta de preços. O jogo só lê a mudança quando você recarrega o filtro ou abre o jogo.">
            {(id) => <input id={id} type="checkbox" checked={f.auto} onChange={(e) => set({ auto: e.target.checked })} />}
          </Row>
        </div>
      </section>
      <section>
        <h2>O que aparece</h2>
        <div className="rows">
          <Choice label="Quanto esconder" help={HIDE[f.hide].help} options={Object.entries(HIDE).map(([id, h]) => [id as HideLevel, h.name])} value={f.hide} onPick={(hide) => set({ hide })} />
          <Choice
            label="Som a partir de"
            help={f.sound === 'none' ? 'Nenhum item faz barulho.' : 'Vale para moedas, runas, essências e afins. Equipamentos e únicos seguem o som do NeverSink.'}
            options={Object.entries(SOUND) as [SoundLevel, string][]}
            value={f.sound}
            onPick={(sound) => set({ sound })}
          />
        </div>
      </section>
      <section>
        <h2>Com os preços de agora</h2>
        {state && !state.tiers.length ? (
          <p className="hint">Ainda não há preços. Eles aparecem aqui assim que a primeira coleta terminar.</p>
        ) : (
          <div className="rows">{state?.tiers.map((t) => <Tier key={t.id} tier={t} names={names} />)}</div>
        )}
      </section>
      <section>
        <h2>Como usar no jogo</h2>
        <ol className="steps">
          <li>Clique em Criar o filtro.</li>
          <li>No jogo, abra Opções, depois Jogo, e procure Filtro de Itens.</li>
          <li>Escolha Vaalet na lista. Se ele não aparecer, recarregue a lista ao lado.</li>
          <li>Para pegar preços novos, recarregue o filtro no mesmo lugar.</li>
        </ol>
      </section>
    </div>
  )
}

function fileHelp(state: FilterState | null): string {
  switch (state?.file) {
    case undefined:
      return ''
    case 'ready':
      return `${FILTER_FILE}, gravado: ${fmtWhen(state!.writtenAt)}.`
    case 'foreign':
      return `Já existe um ${FILTER_FILE} na pasta do jogo que não foi feito pelo app. Renomeie ou apague esse arquivo para continuar.`
    case 'no-game':
      return `Não achei a pasta do jogo (${state!.folder}). Abra o Path of Exile 2 uma vez e volte aqui.`
    default:
      return `Grava o ${FILTER_FILE} na pasta de filtros do jogo.`
  }
}

function Choice<T extends string>(p: { label: string; help: string; options: [T, string][]; value: T; onPick: (v: T) => void }): React.JSX.Element {
  return (
    <div className="row">
      <div>
        <b>{p.label}</b>
        <p>{p.help}</p>
      </div>
      <div className="choice" role="group" aria-label={p.label}>
        {p.options.map(([id, name]) => (
          <button key={id} aria-pressed={id === p.value} onClick={() => p.onPick(id)}>
            {name}
          </button>
        ))}
      </div>
    </div>
  )
}

function Tier({ tier, names }: { tier: FilterTier; names: Record<string, string> | null }): React.JSX.Element {
  const name = (en: string): string => names?.[normKey(en)] ?? en
  return (
    <details className="tier">
      <summary>
        <span className={`drop ${tier.id}`}>{tier.label}</span>
        <span className="dim">
          {tier.items.length === 1 ? '1 item' : `${tier.items.length} itens`}
          {tier.stacks.length > 0 && `, e ${tier.stacks.length} em pilha`}
        </span>
      </summary>
      {tier.items.length > 0 && <p>{tier.items.map(name).join(', ')}.</p>}
      {tier.stacks.length > 0 && (
        <p>
          <b>Em pilha:</b> {tier.stacks.map((s) => `${s.count} ${name(s.name)}`).join(', ')}.
        </p>
      )}
    </details>
  )
}
