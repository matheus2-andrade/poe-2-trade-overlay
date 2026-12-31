import type { BlockReason, CraftResult, CraftSection, EssenceChoice, EssenceResult } from '../../shared/craft'
import { gamePrice, type Rates } from '../../shared/money'

const BLOCKED: Record<BlockReason, { verdict: string; text?: string; no?: boolean }> = {
  state: { verdict: 'não dá', text: 'Corrompido, espelhado ou santificado: não pode mais ser modificado.', no: true },
  full: { verdict: 'sem espaço', text: 'Já tem 3 prefixos e 3 sufixos.', no: true },
  useless: { verdict: 'não compensa', text: 'Nenhum mod de orb que ainda cabe muda o preço.', no: true },
  unidentified: { verdict: 'identifique o item' },
  rarity: { verdict: 'só em raros e mágicos' },
  class: { verdict: 'sem dados', text: 'O app não conhece os mods deste tipo de item.' },
  weights: { verdict: 'sem dados', text: 'Ninguém mediu a chance dos mods deste tipo de item.' },
  headers: { verdict: 'sem dados', text: 'A cópia do jogo veio sem dizer o que é prefixo e o que é sufixo.' }
}

const percent = (p: number): string => (p <= 0 ? 'chance desconhecida' : p < 0.01 ? 'menos de 1%' : `${Math.round(p * 100)}%`)

function Title({ name = 'Crafting', verdict, no }: { name?: string; verdict: string; no?: boolean }): React.JSX.Element {
  return (
    <div className="craft-title">
      <span>{name}</span>
      <span className={no ? 'craft-no' : 'craft-unsure'}>{verdict}</span>
    </div>
  )
}

function Result({ r, names, rates }: { r: CraftResult; names: CraftSection['names']; rates: Rates }): React.JSX.Element {
  const fmt = (ex: number): string => gamePrice(ex, rates)
  const local = (en: string): string => names[en.toLowerCase()] ?? en
  const omens = [...new Set(r.choices.flatMap((c) => c.orb.omen ?? []))]
  // O mais caro com anúncios que bastam para mostrar o valor.
  const top = r.after.find((a) => !a.few)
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
      {!top && !r.thin && r.verdict !== 'no' && r.after.length > 0 && <div className="popup-sub">Poucos anúncios para dizer quanto valeria.</div>}
      <div className="popup-sub">
        {r.thin ? 'Poucos itens parecidos à venda: não gaste contando com lucro.' : r.verdict === 'no' ? 'Nem na conta otimista um mod novo paga o orb.' : 'Pode dar lucro ou prejuízo: o valor final é estimado.'}
      </div>
    </>
  )
}

function Blocked({ reason }: { reason: BlockReason }): React.JSX.Element {
  const { verdict, text, no } = BLOCKED[reason]
  return (
    <>
      <Title verdict={verdict} no={no} />
      {text && <div className="popup-sub">{text}</div>}
    </>
  )
}

/** O que a troca pode levar embora: a essência não escolhe o mod que sai. */
const risk = ({ matter, total }: NonNullable<EssenceChoice['loses']>): string =>
  total === 1
    ? `Tira o único mod que pode sair${matter ? ', que faz o preço' : ''}`
    : `Tira 1 mod ao acaso: ${matter === total ? `todos os ${total}` : matter ? `${matter} de ${total}` : `nenhum dos ${total}`} ${matter && matter !== 1 ? 'fazem' : 'faz'} o preço`

function Essences({ e, now, names, rates }: { e: EssenceResult; now: number | null; names: CraftSection['names']; rates: Rates }): React.JSX.Element | null {
  if (!e.choices.length && !e.working && !e.skipped) return null
  const fmt = (ex: number): string => gamePrice(ex, rates)
  const no = e.choices.length > 0 && !e.working && !e.skipped && e.choices.every((c) => c.verdict === 'no')
  return (
    <div className="craft-essences">
      <Title name="Essências" verdict={e.working ? 'calculando…' : no ? 'não compensam' : e.choices.length ? 'sem garantia' : ''} no={no} />
      {e.choices.map((c) => (
        <div className="craft-orb" key={c.name}>
          <div>
            <span>{names[c.name.toLowerCase()] ?? c.name}</span>
            {!no && <span className={c.verdict === 'no' ? 'craft-no' : 'craft-unsure'}>{c.verdict === 'no' ? 'não compensa' : 'sem garantia'}</span>}
          </div>
          <small>
            custa {fmt(c.cost)} · {c.price === null ? 'poucos anúncios' : now !== null && c.price <= now ? 'não aumenta o preço' : c.few ? 'poucos anúncios' : c.doubtful ? 'preço incerto' : `até ${fmt(c.price)}`}
          </small>
          {c.loses && <small>{risk(c.loses)}</small>}
        </div>
      ))}
      {e.choices.some((c) => c.doubtful) && <div className="popup-sub">Preço incerto: os anúncios com esse mod são de itens bem melhores. Não gaste contando com eles.</div>}
      {e.wait && <div className="popup-sub">Limite de buscas do trade. Aperte de novo em {e.wait}s.</div>}
      {!e.wait && !e.working && e.skipped > 0 && <div className="popup-sub">{e.skipped === 1 ? 'Outra essência serve' : `Outras ${e.skipped} essências servem`} neste item e o app não buscou.</div>}
    </div>
  )
}

/** Seção da etiqueta de preço: se compensa pôr mais um mod no item, com orb ou com essência. */
export function CraftBlock({ craft, rates }: { craft: CraftSection; rates: Rates }): React.JSX.Element {
  const s = craft.state
  return (
    <div className="popup-stats craft">
      {s.kind === 'working' && <div className="popup-sub">Calculando o crafting… {s.done + 1} de {s.total}</div>}
      {s.kind === 'wait' && <div className="popup-sub">Crafting: limite de buscas do trade. Aperte de novo em {s.seconds}s.</div>}
      {s.kind === 'blocked' && <Blocked reason={s.reason} />}
      {s.kind === 'done' && (
        <>
          {typeof s.orbs === 'string' ? <Blocked reason={s.orbs} /> : <Result r={s.orbs} names={craft.names} rates={rates} />}
          <Essences e={s.essences} now={s.essences.now} names={craft.names} rates={rates} />
        </>
      )}
    </div>
  )
}
