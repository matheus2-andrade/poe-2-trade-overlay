import { useEffect, useState } from 'react'
import { buildChange, missingPieces, pieceLabel, summarizeBuild, type CharacterState, type Piece } from '../../shared/character'
import { formatPrice, ratesOf, signedPrice, totalText, type Rates } from '../../shared/money'
import type { PriceSnapshot, Settings } from '../../shared/types'
import { Keys } from './Commands'
import { Remove } from './Confirm'
import { Price } from './Price'

const shortDay = (iso: string): string => new Date(iso).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })
const change = window.overlay.changeCharacter

/** O que falta para o valor estar completo. */
function gaps(missing: number, unpriced: number): string {
  return [missing ? `${missing === 1 ? 'falta ler 1 peça' : `faltam ler ${missing} peças`}` : '', unpriced ? `${unpriced} sem preço` : ''].filter(Boolean).join(', ')
}

export function Character({ snap, settings }: { snap: PriceSnapshot | null; settings: Settings }): React.JSX.Element | null {
  const [state, setState] = useState<CharacterState | null>(null)
  useEffect(() => {
    void window.overlay.getCharacter().then(setState)
    return window.overlay.onCharacter(setState)
  }, [])
  if (!state) return null
  const rates = ratesOf(snap)
  const read = state.reading ? (
    <button className="ghost" onClick={() => void change({ type: 'stop' })}>
      Encerrar leitura
    </button>
  ) : (
    <button onClick={() => void change({ type: 'read' })}>Ler peças no jogo</button>
  )
  const key = ['Ctrl', settings.priceKey]
  if (!state.pieces.length) {
    return (
      <div className="page">
        <section>
          <p className="hint">Veja quanto vale a sua build hoje e quais peças pesam mais nela. Você lê cada peça uma vez; depois, só a que trocar.</p>
          <ol className="steps">
            <li>Clique em Ler peças no jogo.</li>
            <li>No jogo, abra o inventário.</li>
            <li>
              Com o mouse sobre cada peça vestida, aperte <Keys keys={key} />.
            </li>
            <li>
              <Keys keys={['Esc']} /> termina a leitura, e os preços aparecem aqui.
            </li>
          </ol>
          <div className="character-start">{read}</div>
        </section>
      </div>
    )
  }

  const sum = summarizeBuild(state)
  const since = buildChange(state, new Date().toISOString())
  const inEx = (divine: number): number => divine * rates.divineInExalted
  return (
    <div className="page maps character">
      <div className="maps-head">
        <div className="stat">
          Valor da build
          <b className="stash-total-value">{snap && sum.divine > 0 ? <Price text={`${sum.approx ? '~' : ''}${totalText(inEx(sum.divine), rates)}`} /> : '—'}</b>
          {sum.partial && <span className="warn">parcial: {gaps(sum.missing, sum.unpriced)}</span>}
        </div>
        {snap && since && (
          <div className="stat">
            Desde {shortDay(since.since.at)}
            <b className={since.divine < 0 ? 'loss' : undefined}>
              <Price text={signedPrice(inEx(since.divine), rates)} />
            </b>
            {since.partial && '(parcial)'}
          </div>
        )}
        {sum.top && (
          <div className="stat">
            Peça mais cara
            <b>{pieceLabel(state, sum.top.piece)}</b>
            {Math.round(sum.top.share * 100)}% do total
          </div>
        )}
        <div className="maps-actions">
          <button className="ghost" disabled={state.queue.length > 0} onClick={() => void change({ type: 'reprice' })}>
            {state.queue.length ? 'Buscando preços…' : 'Atualizar preços'}
          </button>
          {read}
        </div>
      </div>

      {state.reading && (
        <p className="hint">
          No jogo, aperte <Keys keys={key} /> com o mouse sobre {state.reading.swap === undefined ? 'cada peça vestida' : 'a peça nova'}. <Keys keys={['Esc']} /> termina a leitura.
        </p>
      )}

      <section>
        <table>
          <thead>
            <tr>
              <th>Peça</th>
              <th>Item</th>
              <th className="num">Valor</th>
              <th aria-label="Ações" />
            </tr>
          </thead>
          <tbody>
            {state.pieces.map((p) => (
              <Row key={p.id} piece={p} label={pieceLabel(state, p)} place={state.queue.indexOf(p.id)} rates={rates} />
            ))}
            {missingPieces(state).map((m) => (
              <tr key={m.label}>
                <td className="dim">{m.label}</td>
                <td className="dim" colSpan={3}>
                  ainda não lida
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="hint batch-note">
          É a soma da venda sugerida de cada peça: uma estimativa do que elas valem hoje, não do que você gastou. ~ é um preço aproximado, por falta de anúncios iguais ou melhores.
        </p>
      </section>
    </div>
  )
}

const Swap = (
  <svg viewBox="0 0 20 20" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M4 7.5h12M12.5 4 16 7.500l-3.500 3.500M16 13H4M7.500 9.500 4 13l3.500 3.500" />
  </svg>
)

function Row({ piece: p, label, place, rates }: { piece: Piece; label: string; place: number; rates: Rates }): React.JSX.Element {
  const waiting = place === 0 ? 'buscando…' : place > 0 ? 'na fila' : null
  return (
    <tr>
      <td className="dim">{label}</td>
      <td>
        {p.name}
        {p.about && <div className="map-about">{p.about}</div>}
        {p.problem && !waiting && <div className="map-about warn">{p.price ? `Preço antigo. ${p.problem}` : p.problem}</div>}
      </td>
      <td className="num price">
        {waiting ? (
          <span className="character-wait">{waiting}</span>
        ) : p.price && rates.divineInExalted > 0 ? (
          <Price text={`${p.price.approx ? '~' : ''}${formatPrice(p.price.divine * rates.divineInExalted, rates)}`} />
        ) : (
          <span className="character-wait">sem preço</span>
        )}
      </td>
      <td>
        <div className="character-actions">
          {p.upgradable && (
            <button className="ghost small" onClick={() => void change({ type: 'upgrade', id: p.id })}>
              Achar melhoria
            </button>
          )}
          <button className="icon" title="Trocar por outra peça" aria-label={`Trocar ${label}`} onClick={() => void change({ type: 'read', swap: p.id })}>
            {Swap}
          </button>
          <Remove label={label} ask effect="Ela sai do valor da build. No jogo, nada muda." onClick={() => void change({ type: 'remove', id: p.id })} />
        </div>
      </td>
    </tr>
  )
}
