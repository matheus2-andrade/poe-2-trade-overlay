import type { BlockReason, CraftResult, CraftSection } from '../../shared/craft'
import { gamePrice, type Rates } from '../../shared/money'

const BLOCKED: Record<BlockReason, { verdict: string; text?: string; no?: boolean }> = {
  state: { verdict: 'não dá', text: 'Corrompido, espelhado ou santificado: não pode mais ser modificado.', no: true },
  full: { verdict: 'sem espaço', text: 'Já tem 3 prefixos e 3 sufixos. Trocar mods o app não avalia.', no: true },
  useless: { verdict: 'não compensa', text: 'Nenhum mod que ainda cabe muda o preço.', no: true },
  unidentified: { verdict: 'identifique o item' },
  rarity: { verdict: 'só em raros e mágicos' },
  class: { verdict: 'sem dados', text: 'O app não conhece os mods deste tipo de item.' },
  weights: { verdict: 'sem dados', text: 'Ninguém mediu a chance dos mods deste tipo de item.' },
  headers: { verdict: 'sem dados', text: 'A cópia do jogo veio sem dizer o que é prefixo e o que é sufixo.' }
}

const percent = (p: number): string => (p <= 0 ? 'chance desconhecida' : p < 0.01 ? 'menos de 1%' : `${Math.round(p * 100)}%`)

function Title({ verdict, no }: { verdict: string; no?: boolean }): React.JSX.Element {
  return (
    <div className="craft-title">
      <span>Crafting</span>
      <span className={no ? 'craft-no' : 'craft-unsure'}>{verdict}</span>
    </div>
  )
}

function Result({ r, names, rates }: { r: CraftResult; names: CraftSection['names']; rates: Rates }): React.JSX.Element {
  const fmt = (ex: number): string => gamePrice(ex, rates)
  const local = (en: string): string => names[en.toLowerCase()] ?? en
  const omens = [...new Set(r.choices.flatMap((c) => c.orb.omen ?? []))]
  const [top] = r.after
  return (
    <>
      <Title verdict={r.verdict === 'no' ? 'não compensa' : r.thin ? 'faltam anúncios' : 'sem garantia'} no={r.verdict === 'no'} />
      {r.choices.map((c) => (
        <div className="craft-orb" key={c.orb.name}>
          <div>
            <span>{local(c.orb.name)}{c.orb.omen ? ' *' : ''}</span>
            {r.verdict !== 'no' && !r.thin && <span className={c.verdict === 'no' ? 'craft-no' : 'craft-unsure'}>{c.verdict === 'no' ? 'não compensa' : 'sem garantia'}</span>}
          </div>
          <small>
            custa {fmt(c.cost)}
            {c.chance > 0 ? ` · ${percent(c.chance)} de chance de valorizar` : ''}
          </small>
        </div>
      ))}
      {!r.choices.length && <div className="popup-sub">Sem o preço dos orbs na tabela.</div>}
      {omens.length > 0 && <div className="popup-sub">* com {omens.map(local).join(' ou ')}, já no custo</div>}
      {top && (
        <div className="popup-sub">
          Pode chegar a {fmt(top.price)} com {top.label} ({percent(top.chance)})
        </div>
      )}
      <div className="popup-sub">
        {r.thin ? 'Poucos itens parecidos à venda: não gaste contando com lucro.' : r.verdict === 'no' ? 'Nem na conta otimista um mod novo paga o orb.' : 'Pode dar lucro ou prejuízo: o valor final é estimado.'}
        {r.borrowed ? ' Chances aproximadas, de itens parecidos.' : ''}
      </div>
    </>
  )
}

/** Seção da etiqueta de preço: se compensa pôr mais um mod no item. */
export function CraftBlock({ craft, rates }: { craft: CraftSection; rates: Rates }): React.JSX.Element {
  const s = craft.state
  return (
    <div className="popup-stats craft">
      {s.kind === 'working' && <div className="popup-sub">Calculando o crafting… {s.done + 1} de {s.total}</div>}
      {s.kind === 'wait' && <div className="popup-sub">Crafting: limite de buscas do trade. Aperte de novo em {s.seconds}s.</div>}
      {s.kind === 'blocked' && (
        <>
          <Title verdict={BLOCKED[s.reason].verdict} no={BLOCKED[s.reason].no} />
          {BLOCKED[s.reason].text && <div className="popup-sub">{BLOCKED[s.reason].text}</div>}
        </>
      )}
      {s.kind === 'done' && <Result r={s.result} names={craft.names} rates={rates} />}
    </div>
  )
}
