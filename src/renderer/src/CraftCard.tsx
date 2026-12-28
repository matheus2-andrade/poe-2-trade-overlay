import type { BlockReason, CraftPopup, CraftResult, Orb } from '../../shared/craft'
import { gamePrice } from '../../shared/money'

const BLOCKED: Record<BlockReason, { title: string; text: string; no?: boolean }> = {
  state: { title: 'Não dá para fazer crafting', text: 'O item está corrompido, espelhado ou santificado: não pode mais ser modificado.', no: true },
  full: { title: 'Sem espaço para mod novo', text: 'O item já tem 3 prefixos e 3 sufixos. Daqui em diante, só trocando mods, e isso o app não avalia.', no: true },
  useless: { title: 'Não compensa', text: 'Nenhum mod que ainda cabe neste item muda o preço.', no: true },
  unidentified: { title: 'Identifique o item', text: 'A conta depende dos mods que ele tem.' },
  rarity: { title: 'Só itens raros e mágicos', text: 'O app ainda não avalia crafting em itens brancos, únicos ou moedas.' },
  class: { title: 'Sem dados para este item', text: 'O app ainda não conhece os mods possíveis deste tipo de item.' },
  weights: { title: 'Sem dados para este item', text: 'Ninguém mediu ainda a chance dos mods neste tipo de item. Qualquer número seria chute.' },
  headers: { title: 'Não li os mods do item', text: 'A cópia do jogo veio sem dizer o que é prefixo e o que é sufixo.' }
}

const percent = (p: number): string => (p <= 0 ? 'chance desconhecida' : p < 0.01 ? 'menos de 1%' : `${Math.round(p * 100)}%`)

function Result({ r, craft }: { r: CraftResult; craft: CraftPopup }): React.JSX.Element {
  const fmt = (ex: number): string => gamePrice(ex, craft.rates)
  const local = (en: string): string => craft.names[en.toLowerCase()] ?? en
  const orbName = (o: Orb): string => local(o.name)
  const omens = [...new Set(r.choices.flatMap((c) => c.orb.omen ?? []))]
  const notes = [
    r.left ? `A conta é de um mod só; ${r.left === 1 ? 'sobra mais 1 espaço' : `sobram mais ${r.left} espaços`}.` : '',
    r.unlisted.length ? `${r.unlisted.length === 1 ? '1 mod' : `${r.unlisted.length} mods`} sem anúncios suficientes para comparar.` : '',
    r.unmeasured ? `${r.unmeasured === 1 ? '1 tipo de mod possível tem' : `${r.unmeasured} tipos de mod possíveis têm`} chance desconhecida.` : ''
  ].filter(Boolean)
  return (
    <>
      <div className={`popup-verdict ${r.verdict}`}>{r.verdict === 'no' ? 'Não compensa' : 'Sem garantia'}</div>
      <div className="popup-note">
        {r.verdict === 'no'
          ? 'Nem na conta otimista um mod novo paga o orb.'
          : r.thin
            ? 'Faltam anúncios parecidos para calcular. Não gaste contando com lucro.'
            : 'Pode dar lucro ou prejuízo: o preço do item pronto é só uma estimativa.'}
      </div>
      {r.now !== null && <div className="popup-sub">Hoje vale cerca de {fmt(r.now)}</div>}
      <div className="popup-stats">
        {r.choices.map((c) => (
          <div className="craft-orb" key={c.orb.name}>
            <div>
              <span>{orbName(c.orb)}{c.orb.omen ? ' *' : ''}</span>
              <span className={c.verdict === 'no' ? 'craft-no' : 'craft-unsure'}>{c.verdict === 'no' ? 'não compensa' : 'sem garantia'}</span>
            </div>
            <small>
              custa {fmt(c.cost)}
              {c.chance > 0 ? ` · ${percent(c.chance)} de chance de valorizar` : ''}
            </small>
          </div>
        ))}
        {!r.choices.length && <div className="popup-sub">Sem o preço dos orbs na tabela.</div>}
      </div>
      {omens.length > 0 && <div className="popup-sub">* com {omens.map(local).join(' ou ')}, já no custo</div>}
      {r.after.length > 0 && (
        <div className="popup-stats">
          <div className="popup-sub">Pode chegar a, se sair um mod bom de:</div>
          {r.after.slice(0, 3).map((a) => (
            <div className="popup-stat" key={a.label}>
              <span>{a.label}</span>
              <span>
                {fmt(a.price)} · {percent(a.chance)}
              </span>
            </div>
          ))}
        </div>
      )}
      {notes.length > 0 && <div className="popup-sub">{notes.join(' ')}</div>}
    </>
  )
}

/** Etiqueta da avaliação de crafting. */
export function CraftCard({ craft }: { craft: CraftPopup }): React.JSX.Element {
  const s = craft.state
  const blocked = s.kind === 'blocked' ? BLOCKED[s.reason] : null
  return (
    <div className="popup">
      <div className="popup-name">{craft.name}</div>
      {craft.englishName && craft.englishName !== craft.name && <div className="popup-sub">{craft.englishName}</div>}
      {s.kind === 'working' && (
        <div className="popup-note">
          {s.waiting ? 'Esperando o limite de buscas do trade…' : 'Calculando o crafting…'} {s.done + 1} de {Math.max(s.total, s.done + 1)}
        </div>
      )}
      {s.kind === 'error' && <div className="popup-note">Trade: {s.message}</div>}
      {blocked && (
        <>
          <div className={`popup-verdict ${blocked.no ? 'no' : 'unsure'}`}>{blocked.title}</div>
          <div className="popup-note">{blocked.text}</div>
        </>
      )}
      {s.kind === 'done' && <Result r={s.result} craft={craft} />}
      <div className="popup-foot">{s.kind === 'done' ? 'um mod novo por vez · chances estimadas pela comunidade · Esc fecha' : 'Esc fecha'}</div>
    </div>
  )
}
