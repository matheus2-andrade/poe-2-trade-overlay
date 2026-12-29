import { useEffect, useRef, useState } from 'react'
import { batchOf, changeMaps, costMissing, costPerMap, currencyValue, draftBatch, ENOUGH_MAPS, gainOf, mapMissing, MAX_COSTS, mapsOf, netOf, summarize, webLink, type BatchCost, type MapAction, type MapBatch, type MapPatch, type MapSummary } from '../../shared/mapBatch'
import { openMap, type MapLog, type MapRecord } from '../../shared/mapSession'
import { formatPrice, ratesOf, signedPrice, type Rates } from '../../shared/money'
import { normKey } from '../../shared/tradeData'
import type { PriceSnapshot, Settings } from '../../shared/types'
import { Keys } from './Commands'
import { Confirm, Remove } from './Confirm'
import { comma, decimal, fmtDate } from './format'
import { Price } from './Price'
import { Text } from './Quick'
import { Row } from './SettingsPage'

interface Props {
  log: MapLog
  snap: PriceSnapshot | null
  /** Nomes em português pelo nome em inglês normalizado. */
  names: Record<string, string> | null
  settings: Settings
  /** Lote que está sendo criado. */
  draft: MapLog | null
  setDraft: React.Dispatch<React.SetStateAction<MapLog | null>>
}

const change = (action: MapAction): Promise<MapLog> => window.overlay.changeMaps(action)
const plural = (n: number, one: string, many: string): string => `${n} ${n === 1 ? one : many}`

export function Maps(props: Props): React.JSX.Element {
  const { log, snap } = props
  const [viewing, setViewing] = useState<number | null>(null)
  const rates = ratesOf(snap)
  const batch = log.batches.find((b) => b.id === viewing)
  const create = (from?: MapBatch): void => props.setDraft(draftBatch(log, currencyValue(snap), from))
  if (props.draft) return <NewBatch {...props} draft={props.draft} rates={rates} view={setViewing} />
  return batch ? (
    <BatchPage key={batch.id} {...props} rates={rates} batch={batch} view={setViewing} create={create} />
  ) : (
    <AllMaps {...props} rates={rates} view={setViewing} create={create} />
  )
}

type View = { rates: Rates; view: (id: number | null) => void }
type PageProps = Props & View & { create: (from?: MapBatch) => void }

/** Nada é gravado até "Criar lote". */
function NewBatch({ snap, names, rates, view, draft, setDraft }: Props & View & { draft: MapLog }): React.JSX.Element {
  const [batch] = draft.batches
  const act = (action: MapAction): void => setDraft((d) => d && changeMaps(d, action, currencyValue(snap)))
  const save = async (): Promise<void> => {
    const log = await change({ type: 'create', name: batch.name, costs: batch.costs, use: draft.activeBatch !== null })
    setDraft(null)
    view(log.batches[0].id)
  }
  return (
    <div className="page maps">
      <h2>Novo lote</h2>
      <BatchFields log={draft} batch={batch} act={act} />
      <Costs batch={batch} snap={snap} names={names} rates={rates} act={act} />
      <div className="batch-create">
        <button className="ghost" onClick={() => setDraft(null)}>
          Cancelar
        </button>
        <button onClick={() => void save()}>Criar lote</button>
      </div>
    </div>
  )
}

type Act = (action: MapAction) => unknown

function BatchFields({ log, batch, act, help }: { log: MapLog; batch: MapBatch; act: Act; help?: string }): React.JSX.Element {
  return (
    <div className="rows">
      <Row label="Nome do lote" help={help}>
        {(id) => <Text id={id} label="Nome do lote" placeholder="Abismo com 3 tabuletas" value={batch.name} max={40} commit={(name) => act({ type: 'rename', id: batch.id, name })} />}
      </Row>
      <Row label="Receber os próximos mapas" help="Cada mapa que você começar entra neste lote.">
        {(id) => <input id={id} type="checkbox" checked={log.activeBatch === batch.id} onChange={(e) => act({ type: 'use', id: e.target.checked ? batch.id : null })} />}
      </Row>
    </div>
  )
}

function AllMaps({ log, snap, names, rates, settings, view, create }: PageProps): React.JSX.Element {
  const loose = log.maps.filter((m) => m.batch === undefined).length
  return (
    <div className="page maps">
      {log.maps.length > 0 && <Stats sum={summarize(log, log.maps, rates)} rates={rates} />}

      <section>
        <div className="section-head">
          <h2>Lotes</h2>
          <button className="small" onClick={() => create()}>
            Novo lote
          </button>
        </div>
        {log.batches.length === 0 ? (
          <p className="hint">
            Testando um setup de tabuletas e mapas? Crie um lote, diga quanto ele custou, e os próximos mapas entram nele. Cada lote tem a sua média de lucro, já
            sem o custo, e de tempo.
          </p>
        ) : (
          <>
            <div className="rows">
              <Row label="Próximos mapas entram em">
                {(id) => (
                  <select id={id} value={log.activeBatch ?? ''} onChange={(e) => void change({ type: 'use', id: e.target.value ? Number(e.target.value) : null })}>
                    <BatchOptions log={log} />
                  </select>
                )}
              </Row>
            </div>
            <table>
              <thead>
                <tr>
                  <th>Lote</th>
                  <th className="num">Mapas</th>
                  <th className="num wide">Custo por mapa</th>
                  <th className="num">Lucro por mapa</th>
                  <th className="num">Por hora</th>
                  <th className="num wide">Tempo médio</th>
                </tr>
              </thead>
              <tbody>
                {log.batches.map((b) => (
                  <BatchRow key={b.id} log={log} batch={b} rates={rates} open={() => view(b.id)} />
                ))}
              </tbody>
            </table>
          </>
        )}
      </section>

      <section>
        <div className="section-head">
          <h2>{log.maps.length ? 'Histórico' : 'Nenhum mapa medido ainda'}</h2>
          {loose > 0 && (
            <Confirm
              trigger={{ className: 'ghost small', children: 'Apagar histórico' }}
              question={log.batches.length ? 'Apagar os mapas sem lote?' : 'Apagar todos os mapas?'}
              effect={`${plural(loose, 'mapa sai', 'mapas saem')} do histórico e das médias.${log.batches.length ? ' Os lotes ficam como estão.' : ''} Não dá para desfazer.`}
              action="Apagar histórico"
              onConfirm={() => void change({ type: 'clear' })}
            />
          )}
        </div>
        {log.maps.length ? <History log={log} maps={log.maps} rates={rates} snap={snap} names={names} /> : <Steps settings={settings} />}
      </section>
    </div>
  )
}

function Steps({ settings }: { settings: Settings }): React.JSX.Element {
  return (
    <>
      <ol className="steps">
        <li>
          Ao começar o mapa, abra o inventário e aperte <Keys keys={['Ctrl', 'Shift', settings.mapKey]} />.
        </li>
        <li>No fim, antes de guardar os itens no baú, abra o inventário de novo e aperte o mesmo atalho para encerrar.</li>
      </ol>
      <p className="hint">O lucro é a diferença entre as duas leituras. O que você guardar no baú ou vender no meio do mapa não é contado.</p>
    </>
  )
}

function BatchRow({ log, batch, rates, open }: { log: MapLog; batch: MapBatch; rates: Rates; open: () => void }): React.JSX.Element {
  const sum = summarize(log, mapsOf(log, batch), rates)
  // Com mapas feitos, o que eles gastaram de verdade: nem todo mapa gasta tudo.
  const cost = sum.maps ? sum.cost / sum.maps : costPerMap(batch, rates)
  return (
    <tr>
      <td>
        <button className="link" onClick={open}>
          {batch.name}
        </button>
      </td>
      <td className="num">{sum.maps}</td>
      <td className="num wide dim">
        {cost > 0 ? <Price text={formatPrice(cost, rates)} /> : '—'}
        {costMissing(batch) && ' (parcial)'}
      </td>
      <Profit value={sum.maps ? sum.exalted / sum.maps : undefined} rates={rates} partial={sum.partial > 0 || costMissing(batch)} />
      <Profit value={perHour(sum)} rates={rates} />
      <td className="num wide">{sum.timed ? minutes(sum.minutes / sum.timed) : '—'}</td>
    </tr>
  )
}

function BatchPage({ log, snap, names, settings, rates, batch, view, create }: PageProps & { batch: MapBatch }): React.JSX.Element {
  const maps = mapsOf(log, batch)
  const sum = summarize(log, maps, rates)
  return (
    <div className="page maps">
      <div className="section-head batch-head">
        <button className="ghost small" onClick={() => view(null)}>
          ← Todos os mapas
        </button>
        <div className="maps-actions">
          <button className="ghost small" onClick={() => create(batch)}>
            Duplicar
          </button>
          <Confirm
            trigger={{ className: 'ghost small', children: 'Apagar lote' }}
            question={`Apagar ${batch.name}?`}
            effect="Os custos dele se perdem. Os mapas continuam no histórico, sem lote. Não dá para desfazer."
            action="Apagar lote"
            onConfirm={() => {
              view(null)
              void change({ type: 'remove', id: batch.id })
            }}
          />
        </div>
      </div>

      <BatchFields log={log} batch={batch} act={change} help="O que você mudar nesta página já fica salvo." />

      {sum.maps > 0 && (
        <div>
          <Stats sum={sum} rates={rates} time />
          <p className="hint batch-note">{notes(sum, rates).join(' ')}</p>
        </div>
      )}

      <Costs batch={batch} snap={snap} names={names} rates={rates} act={change} />

      <section>
        <h2>Mapas</h2>
        {maps.length ? (
          <History log={log} maps={maps} rates={rates} snap={snap} names={names} inBatch />
        ) : (
          <p className="hint">
            Nenhum mapa neste lote ainda. Use as tabuletas e o mapa no dispositivo, abra o inventário e aperte <Keys keys={['Ctrl', 'Shift', settings.mapKey]} /> para
            começar. Para trazer um mapa já feito, escolha este lote ao lado dele no histórico.
          </p>
        )}
      </section>
    </div>
  )
}

function Costs({ batch, snap, names, rates, act }: Pick<Props, 'snap' | 'names'> & { batch: MapBatch; rates: Rates; act: Act }): React.JSX.Element {
  return (
    <section>
      <h2>Custo</h2>
      <p className="hint">
        Diga o que comprou e quantos mapas dura: uma tabuleta normal dura 10, um mapa dura 1. O custo é dividido por esses mapas; se passar deles, conta como se
        você comprasse de novo. Se um mapa não gastou tudo, como um de Grand Expedition que não usa tabuletas, clique no nome dele na lista e desligue o que ele
        não gastou.
      </p>
      {batch.costs.length > 0 && (
        <div className="rows cost-list">
          <div className="cost cost-head">
            <span>O que é</span>
            <span>Valor total</span>
            <span>Moeda</span>
            <span>Dura (mapas)</span>
            <span className="num">Por mapa</span>
            <span />
            <span />
          </div>
          {batch.costs.map((c, i) => (
            <Cost key={c.id} cost={c} index={i} snap={snap} names={names} rates={rates} edit={(patch) => act({ type: 'editCost', id: batch.id, index: i, patch })} remove={() => act({ type: 'removeCost', id: batch.id, index: i })} />
          ))}
        </div>
      )}
      {batch.costs.length < MAX_COSTS && (
        <button className="ghost small cost-add" onClick={() => act({ type: 'addCost', id: batch.id })}>
          Adicionar custo
        </button>
      )}
    </section>
  )
}

type CostEdit = Partial<Omit<BatchCost, 'id' | 'divine'>>

function Cost({ cost: c, index, snap, names, rates, edit, remove }: Pick<Props, 'snap' | 'names'> & { cost: BatchCost; index: number; rates: Rates; edit: (patch: CostEdit) => unknown; remove: () => unknown }): React.JSX.Element {
  const [linking, setLinking] = useState(false)
  const name = c.label || `custo ${index + 1}`
  /** Campo vazio ou texto que não é número mantém o que estava. */
  const setNumber = (key: 'amount' | 'maps', text: string): void => {
    const value = Number(text.replace(',', '.'))
    if (text.trim() && Number.isFinite(value)) edit({ [key]: value })
  }
  return (
    <div className="cost">
      <Text label={`O que é o custo ${index + 1}`} placeholder="Tabuletas" value={c.label} max={60} commit={(label) => edit({ label })} />
      <Text label={`Valor de ${name}`} placeholder="0" value={comma(c.amount)} max={9} commit={(v) => setNumber('amount', v)} />
      <CurrencySelect label={`Moeda de ${name}`} value={c.currency} snap={snap} names={names} commit={(currency) => edit({ currency })} />
      <Text label={`Quantos mapas dura ${name}`} placeholder="10" value={String(c.maps)} max={4} commit={(v) => setNumber('maps', v)} />
      <span className="num">
        {c.amount > 0 && c.divine === undefined ? 'sem cotação' : <Price text={formatPrice(costPerMap({ id: 0, name: '', costs: [c] }, rates), rates)} />}
      </span>
      <button type="button" className="icon" aria-label={`${c.link ? 'Editar' : 'Adicionar'} link de ${name}`} title={c.link ? 'Editar link' : 'Adicionar link'} aria-expanded={linking}
        // Sem isto, o clique tira o foco do campo, que salva e fecha, e depois o abre de novo.
        onMouseDown={(e) => e.preventDefault()}
        onClick={() => {
          if (linking && document.activeElement instanceof HTMLElement) document.activeElement.blur()
          setLinking(!linking)
        }}
      >
        <svg viewBox="0 0 20 20" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M8.5 11.5a3.2 3.2 0 0 0 4.5 0l3-3A3.2 3.2 0 0 0 11.5 4l-1 1M11.5 8.5a3.2 3.2 0 0 0-4.5 0l-3 3A3.2 3.2 0 0 0 8.5 16l1-1" />
        </svg>
      </button>
      <Remove label={name} ask={!!(c.label || c.amount || c.link)} effect="O custo sai da conta de todos os mapas deste lote." onClick={remove} />
      {linking ? (
        <LinkField label={`Link de ${name}`} value={c.link ?? ''} commit={(link) => edit({ link })} close={() => setLinking(false)} />
      ) : (
        c.link && (
          <a className="cost-link" href={c.link} target="_blank" rel="noreferrer" title={c.link}>
            Abrir {new URL(c.link).hostname.replace(/^www\./, '')}
          </a>
        )
      )}
    </div>
  )
}

/** Salva ao sair do campo ou com Enter; vazio tira o link, e um endereço errado continua no campo com o aviso. */
function LinkField({ label, value, commit, close }: { label: string; value: string; commit: (link: string) => unknown; close: () => void }): React.JSX.Element {
  const [text, setText] = useState(value)
  const [wrong, setWrong] = useState(false)
  const save = (): void => {
    if (text.trim() && !webLink(text)) return setWrong(true)
    if (text.trim() !== value) commit(text)
    close()
  }
  return (
    <div className="cost-link">
      <input
        aria-label={label}
        aria-invalid={wrong}
        placeholder="Cole o endereço da página, como uma busca no trade"
        spellCheck={false}
        autoFocus
        value={text}
        onChange={(e) => {
          setText(e.target.value)
          setWrong(false)
        }}
        onBlur={save}
        onKeyDown={(e) => {
          if (e.key === 'Enter') save()
          if (e.key === 'Escape') close()
        }}
      />
      {wrong && (
        <small className="loss" role="status">
          Isso não é o endereço de uma página. Copie o endereço inteiro do navegador, ou aperte Esc para desistir.
        </small>
      )}
    </div>
  )
}

/** O que ajuda a decidir se dá para confiar na média. */
function notes(sum: MapSummary, rates: Rates): string[] {
  const average = sum.exalted / sum.maps
  const cost = sum.cost / sum.maps
  return [
    ...(cost > 0 ? [`Em média, cada mapa rendeu ${signedPrice(average + cost, rates)} e custou ${formatPrice(cost, rates)}.`] : []),
    ...(sum.withoutBest !== undefined ? [`Sem o melhor mapa, a média seria ${signedPrice(sum.withoutBest, rates)}.`] : []),
    ...(sum.lost ? [`${plural(sum.lost, 'mapa perdido conta', 'mapas perdidos contam')} com o custo.`] : []),
    ...(sum.partial ? [`${plural(sum.partial, 'mapa tem', 'mapas têm')} leitura parcial.`] : []),
    ...(sum.maps < ENOUGH_MAPS ? [`Com menos de ${ENOUGH_MAPS} mapas, um drop de sorte ainda muda muito a média.`] : []),
    'O tempo vai do começo ao fim de cada mapa, sem os intervalos.'
  ]
}

/** As três moedas de sempre primeiro; depois as outras da tabela de preços, em ordem alfabética. */
function CurrencySelect(p: { label: string; value: string; snap: PriceSnapshot | null; names: Props['names']; commit: (id: string) => void }): React.JSX.Element {
  const main = [
    ['divine', 'Divine'],
    ['chaos', 'Caos'],
    ['exalted', 'Exalted']
  ]
  const others = (p.snap?.items ?? [])
    .filter((i) => i.category === 'Currency' && !main.some(([id]) => id === i.id))
    .map((i) => [i.id, p.names?.[normKey(i.name)] ?? i.name])
    .sort((a, b) => a[1].localeCompare(b[1], 'pt-BR'))
  const missing = ![...main, ...others].some(([id]) => id === p.value)
  const option = ([id, name]: string[]): React.JSX.Element => (
    <option key={id} value={id}>
      {name}
    </option>
  )
  return (
    <select aria-label={p.label} value={p.value} onChange={(e) => p.commit(e.target.value)}>
      {main.map(option)}
      {missing && option([p.value, p.value])}
      {others.length > 0 && <optgroup label="Outras moedas">{others.map(option)}</optgroup>}
    </select>
  )
}

function BatchOptions({ log }: { log: MapLog }): React.JSX.Element {
  return (
    <>
      <option value="">Sem lote</option>
      {log.batches.map((b) => (
        <option key={b.id} value={b.id}>
          {b.name}
        </option>
      ))}
    </>
  )
}

/** O que muda a conta deste mapa e não aparece nas colunas. */
function tags(log: MapLog, m: MapRecord): string {
  const skipped = (batchOf(log, m)?.costs ?? []).flatMap((c, i) => (m.skip?.includes(c.id) ? [c.label || `custo ${i + 1}`] : []))
  return [skipped.length ? `não gastou ${skipped.join(', ')}` : '', m.extra ? `${m.extra.amount > 0 ? 'ganho' : 'gasto'} extra` : ''].filter(Boolean).join(' · ')
}

/** Caveira e texto: o mapa perdido se acha de relance, sem depender só da cor. */
function Lost(): React.JSX.Element {
  return (
    <span className="mark bad" title="Você morreu e não deu para voltar. O custo conta na média.">
      <svg viewBox="0 0 20 20" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" aria-hidden="true">
        <path d="M10 2.2a7 7 0 0 0-4.2 12.6v3h8.4v-3A7 7 0 0 0 10 2.2zM10 15.2v2.6" />
        <path d="M7.3 8.2a1.7 1.7 0 1 0 .01 0zM12.7 8.2a1.7 1.7 0 1 0 .01 0z" fill="currentColor" stroke="none" />
      </svg>
      Perdido
    </span>
  )
}

type HistoryProps = Pick<Props, 'log' | 'snap' | 'names'> & { maps: MapRecord[]; rates: Rates; inBatch?: boolean }

function History({ log, maps, rates, snap, names, inBatch }: HistoryProps): React.JSX.Element {
  const [marked, setMarked] = useState<ReadonlySet<number>>(new Set())
  const [editing, setEditing] = useState<number[] | null>(null)
  const open = openMap(log, new Date().toISOString())
  // Um mapa marcado pode ter sido apagado ou ido para outro lote.
  const chosen = maps.filter((m) => marked.has(m.number)).map((m) => m.number)
  const mark = (number: number, on: boolean): void => {
    const next = new Set(marked)
    if (on) next.add(number)
    else next.delete(number)
    setMarked(next)
  }
  const showBatch = !inBatch && log.batches.length > 0
  return (
    <>
      <table>
        <thead>
          <tr>
            <th className="check">
              <input
                type="checkbox"
                aria-label="Marcar todos os mapas"
                checked={chosen.length === maps.length}
                onChange={(e) => setMarked(new Set(e.target.checked ? maps.map((m) => m.number) : []))}
              />
            </th>
            <th>Mapa</th>
            <th className="wide">Começo</th>
            <th>Duração</th>
            {showBatch && <th>Lote</th>}
            {inBatch && <th className="num">Antes do custo</th>}
            <th className="num">Lucro</th>
          </tr>
        </thead>
        <tbody>
          {maps.map((m) => {
            const running = m === open
            const gain = gainOf(m, rates)
            const about = tags(log, m)
            return (
              <tr key={m.number}>
                <td className="check">
                  <input type="checkbox" aria-label={`Marcar o mapa ${m.number}`} checked={marked.has(m.number)} onChange={(e) => mark(m.number, e.target.checked)} />
                </td>
                <td>
                  <div className="map-name">
                    <span>
                      <button className="link" onClick={() => setEditing([m.number])}>
                        {m.name ?? `Mapa ${m.number}`}
                      </button>
                      {m.name && <span className="dim"> {m.number}</span>}
                      {running && ' (em andamento)'}
                    </span>
                    {m.lost && <Lost />}
                  </div>
                  {about && <div className="map-about">{about}</div>}
                </td>
                <td className="wide">{fmtDate(m.startedAt)}</td>
                <td>{m.endedAt ? `${Math.max(1, Math.round((Date.parse(m.endedAt) - Date.parse(m.startedAt)) / 60_000))} min` : '—'}</td>
                {showBatch && (
                  <td>
                    <select
                      className="small"
                      aria-label={`Lote do mapa ${m.number}`}
                      value={m.batch ?? ''}
                      onChange={(e) => void change({ type: 'editMaps', maps: [m.number], patch: { batch: e.target.value ? Number(e.target.value) : null } })}
                    >
                      <BatchOptions log={log} />
                    </select>
                  </td>
                )}
                {inBatch && <td className="num dim">{gain === undefined ? '—' : <Price text={signedPrice(gain, rates)} />}</td>}
                <Profit value={netOf(log, m, rates)} rates={rates} partial={m.partial || mapMissing(log, m)} empty={running ? '—' : 'não encerrado'} />
              </tr>
            )
          })}
        </tbody>
      </table>
      {chosen.length > 0 && (
        <div className="marked-bar">
          <span>{plural(chosen.length, 'mapa marcado', 'mapas marcados')}</span>
          <button className="ghost small" onClick={() => setMarked(new Set())}>
            Desmarcar
          </button>
          <button className="ghost small" onClick={() => setEditing(chosen)}>
            Editar
          </button>
        </div>
      )}
      {editing && (
        <MapDialog
          log={log}
          maps={log.maps.filter((m) => editing.includes(m.number))}
          snap={snap}
          names={names}
          onClose={() => {
            setEditing(null)
            setMarked(new Set())
          }}
        />
      )}
    </>
  )
}

/** O valor que todos têm, ou undefined quando são diferentes. */
const shared = <T,>(maps: MapRecord[], get: (m: MapRecord) => T): T | undefined => (maps.every((m) => get(m) === get(maps[0])) ? get(maps[0]) : undefined)

/** Edita um mapa ou todos os marcados de uma vez; cada mudança vale na hora. */
function MapDialog({ log, maps, snap, names, onClose }: Pick<Props, 'log' | 'snap' | 'names'> & { maps: MapRecord[]; onClose: () => void }): React.JSX.Element | null {
  const ref = useRef<HTMLDialogElement>(null)
  const done = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    if (!ref.current?.open) ref.current?.showModal()
    done.current?.focus()
  }, [])
  const [first] = maps
  if (!first) return null
  const one = maps.length === 1
  const erase = one ? 'Apagar mapa' : `Apagar ${maps.length} mapas`
  const numbers = maps.map((m) => m.number)
  const edit = (patch: MapPatch): void => void change({ type: 'editMaps', maps: numbers, patch })
  const batchId = shared(maps, (m) => m.batch ?? null)
  const costs = (batchId !== undefined && batchOf(log, first)?.costs) || []
  const lost = maps.filter((m) => m.lost).length
  const some = 'Hoje, só em alguns dos mapas marcados.'
  return (
    <dialog
      ref={ref}
      className="update-dialog map-dialog"
      aria-labelledby="map-title"
      onCancel={(e) => {
        e.preventDefault()
        // Sair do campo é o que salva o que foi digitado.
        if (document.activeElement instanceof HTMLElement) document.activeElement.blur()
        onClose()
      }}
    >
      <header>
        <h2 id="map-title">{one ? `Mapa ${first.number}` : `${maps.length} mapas`}</h2>
        <p>{one ? fmtDate(first.startedAt) : 'O que você mudar vale para todos eles.'}</p>
      </header>
      <div className="dialog-rows">
        <Row label="Nome">
          {(id) => <Text id={id} label="Nome" placeholder={one ? `Mapa ${first.number}` : 'Grand Expedition'} value={shared(maps, (m) => m.name) ?? ''} max={40} commit={(name) => edit({ name })} />}
        </Row>
        {log.batches.length > 0 && (
          <Row label="Lote">
            {(id) => (
              <select id={id} value={batchId === undefined ? 'mixed' : (batchId ?? '')} onChange={(e) => edit({ batch: e.target.value ? Number(e.target.value) : null })}>
                {batchId === undefined && (
                  <option value="mixed" disabled>
                    Lotes diferentes
                  </option>
                )}
                <BatchOptions log={log} />
              </select>
            )}
          </Row>
        )}
        {costs.map((c, i) => {
          const using = maps.filter((m) => !m.skip?.includes(c.id)).length
          const id = `map-cost-${c.id}`
          return (
            <div className="row" key={c.id}>
              <div>
                <label htmlFor={id}>Gastou {c.label || `custo ${i + 1}`}</label>
                {using > 0 && using < maps.length && <p>{some}</p>}
              </div>
              <input id={id} type="checkbox" checked={using === maps.length} onChange={(e) => edit({ uses: { cost: c.id, on: e.target.checked } })} />
            </div>
          )
        })}
        <Row label="Perdi o mapa" help={lost && lost < maps.length ? some : 'Você morreu e não deu para voltar. O custo continua na conta.'}>
          {(id) => <input id={id} type="checkbox" checked={lost === maps.length} onChange={(e) => edit({ lost: e.target.checked })} />}
        </Row>
        {one && (
          <Row label="Ganho extra" help="Um raro que você vendeu, por exemplo. Use um valor negativo para um gasto só deste mapa.">
            {(id) => <ExtraField id={id} map={first} snap={snap} names={names} edit={edit} />}
          </Row>
        )}
      </div>
      <footer>
        <Confirm
          trigger={{ className: 'ghost small', children: erase }}
          question={one ? `Apagar ${first.name ?? `Mapa ${first.number}`}?` : `Apagar os ${maps.length} mapas?`}
          effect={`${one ? 'Ele sai' : 'Eles saem'} do histórico e das médias. Não dá para desfazer.`}
          action={erase}
          onConfirm={() => {
            onClose()
            void change({ type: 'removeMaps', maps: numbers })
          }}
        />
        <button ref={done} onClick={onClose}>
          Pronto
        </button>
      </footer>
    </dialog>
  )
}

/** Valor e moeda. A moeda escolhida antes do valor fica guardada aqui até ele chegar. */
function ExtraField({ id, map, snap, names, edit }: { id: string; map: MapRecord; snap: Props['snap']; names: Props['names']; edit: (patch: MapPatch) => void }): React.JSX.Element {
  const [currency, setCurrency] = useState(map.extra?.currency ?? 'divine')
  return (
    <div className="extra">
      <Text
        id={id}
        label="Ganho extra"
        placeholder="0"
        value={map.extra ? comma(map.extra.amount) : ''}
        max={9}
        commit={(text) => {
          const amount = Number(text.replace(',', '.').replace('−', '-'))
          if (Number.isFinite(amount)) edit({ extra: { amount, currency } })
        }}
      />
      <CurrencySelect
        label="Moeda do ganho extra"
        value={map.extra?.currency ?? currency}
        snap={snap}
        names={names}
        commit={(next) => {
          setCurrency(next)
          if (map.extra) edit({ extra: { currency: next } })
        }}
      />
    </div>
  )
}

/** Célula de lucro: a cor da moeda no ganho, vermelho e "−" no prejuízo. */
function Profit({ value, rates, partial, empty = '—' }: { value?: number; rates: Rates; partial?: boolean; empty?: string }): React.JSX.Element {
  return (
    <td className={`num ${value === undefined ? 'dim' : value < 0 ? 'loss' : 'price'}`}>
      {value === undefined ? empty : <Price text={signedPrice(value, rates)} />}
      {partial && value !== undefined && ' (parcial)'}
    </td>
  )
}

const minutes = (v: number): string => `${v < 10 ? decimal(v) : Math.round(v)} min`
const perHour = (sum: MapSummary): number | undefined => (sum.minutes >= 1 ? (sum.exalted / sum.minutes) * 60 : undefined)

function Stats({ sum, rates, time }: { sum: MapSummary; rates: Rates; time?: boolean }): React.JSX.Element {
  const hour = perHour(sum)
  return (
    <div className="maps-head">
      {sum.maps > 0 && <Stat label="Lucro por mapa" value={signedPrice(sum.exalted / sum.maps, rates)} loss={sum.exalted < 0} />}
      {hour !== undefined && <Stat label="Por hora" value={signedPrice(hour, rates)} loss={hour < 0} />}
      {time && sum.timed > 0 && <Stat label="Tempo médio" value={minutes(sum.minutes / sum.timed)} />}
      <Stat label="Lucro total" value={signedPrice(sum.exalted, rates)} loss={sum.exalted < 0} />
      <Stat label="Mapas medidos" value={String(sum.maps)} />
    </div>
  )
}

function Stat({ label, value, loss }: { label: string; value: string; loss?: boolean }): React.JSX.Element {
  return (
    <div className="stat">
      <span>{label}</span>
      <b className={loss ? 'loss' : undefined}>
        <Price text={value} />
      </b>
    </div>
  )
}
