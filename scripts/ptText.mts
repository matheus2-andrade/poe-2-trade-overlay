/** Texto do Ctrl+C no cliente em português, a partir de um anúncio do site de trade. */
export const clean = (s: string): string => s.replace(/\[([^\]|]+\|)?([^\]]+)\]/g, '$2')

const RARITY: Record<string, string> = { Unique: 'Único', Rare: 'Raro', Magic: 'Mágico', Normal: 'Normal' }

export function ptText(it: any): string {
  const mod = (kind: string, m: any): string => {
    const mags = (m.mods ?? []).length === 1 ? m.mods[0].magnitudes : []
    let i = 0
    return `{ ${kind} }\n${clean(m.description).replace(/\d+(?:\.\d+)?/g, (n) => {
      const g = mags[i++]
      return g && g.min !== g.max && !g.min.startsWith('-') ? `${n}(${g.min}-${g.max})` : n
    })}`
  }
  return [
    `Classe do Item: ${clean(it.properties?.[0]?.name ?? '')}`,
    `Raridade: ${RARITY[it.rarity]}`,
    ...(it.name ? [it.name] : []),
    it.typeLine,
    '--------',
    ...(it.properties ?? []).slice(1).filter((p: any) => p.values.length).map((p: any) => `${clean(p.name)}: ${p.values.map((v: any) => v[0]).join(', ')}`),
    ...(it.sockets?.length ? [`Soquetes: ${it.sockets.map(() => 'S').join(' ')}`] : []),
    '--------',
    `Nível do Item: ${it.ilvl}`,
    '--------',
    ...(it.enchantMods ?? []).map((m: any) => `${clean(m.description)} (enchant)`),
    ...(it.runeMods ?? []).map((m: any) => `${clean(m.description)} (rune)`),
    ...(it.grantedSkills ?? []).map((g: any) => `${g.name}: ${clean(g.values[0][0])}`),
    ...(it.implicitMods ?? []).map((m: any) => mod('Modificador Implícito', m)),
    '--------',
    // O trade marca o lado no tier: "P3" ou "S1".
    ...(it.explicitMods ?? []).map((m: any) => mod(/^S/.test(m.mods?.[0]?.tier ?? '') ? 'Modificador de Sufixo' : 'Modificador de Prefixo', m)),
    ...(it.corrupted ? ['--------', 'Corrompido'] : [])
  ].join('\n')
}

