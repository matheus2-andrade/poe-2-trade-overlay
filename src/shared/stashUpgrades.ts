/* Espaços da 2ª à 5ª sub-aba dos Aprimoramentos do baú (a 1ª, de runas, está em stashTab.ts).
 * Nomes conferidos comparando cada desenho, inclusive os apagados dos espaços vazios, com os ícones do poe.ninja.
 *
 * `null` = espaço sem nome certo, identificado pelo ícone na hora da leitura. São os itens que o poe.ninja
 * não listava em 23/12/2026 e dois pares de runas antigas com desenho idêntico (Blades/Dueling e
 * Mechanism/the Titan): sem saber qual é qual, a pilha sai como não reconhecida. Splinters e Extraction
 * também são idênticas, mas a descrição no jogo confirmou o espaço da Splinters. */
import type { TabSlot } from './stashTab'

/** Distância entre dois espaços vizinhos. */
const STEP = 67.5

const row = (x: number, y: number, items: (string | null)[]): TabSlot[] =>
  items.map((item, i) => ({ x: x + i * STEP, y, item: item ?? undefined }))

/** Segunda sub-aba: runas de proteção, antigas e lendárias. */
export const ANCIENT_TAB: TabSlot[] = [
  ...row(0, 0, [
    'Warding Rune of Reinforcement', 'Warding Rune of Protection', 'Warding Rune of Disintegration',
    'Warding Rune of Symbiosis', 'Warding Rune of Stability', 'Warding Rune of Glancing', 'Warding Rune of Armature',
    'Warding Rune of Obsession', 'Warding Rune of Equinox'
  ]),
  ...row(0, 67.5, [
    'Warding Rune of Desperation', 'Warding Rune of Courage', 'Warding Rune of Nourishment', 'Warding Rune of Heart',
    'Warding Rune of Annihilation', 'Warding Rune of Salvaging'
  ]),
  ...row(438.75, 67.5, ['Warding Rune of Bodyguards', 'Warding Rune of Hollowing']),
  ...row(0, 142, [
    'Ancient Rune of Splinters', null, null, 'Ancient Rune of Shattering', 'Ancient Rune of Prowess', 'Ancient Rune of Control',
    'Ancient Rune of Discovery', 'Ancient Rune of Decay', 'Ancient Rune of Witchcraft'
  ]),
  ...row(0, 209.5, [
    'Ancient Rune of the Horde', 'Ancient Rune of Animosity', 'Ancient Rune of Detonation',
    'Ancient Rune of Retaliation', 'Ancient Rune of Extraction', null, null
  ]),
  ...row(0, 277, [
    'Rune of Vitality', 'Rune of the Hunt', 'Rune of Liberation', 'Rune of Culmination', 'Rune of Renown',
    'Rune of Accumulation', 'Rune of Foundations', 'Rune of the Prism', 'Rune of the Blossom'
  ]),
  ...row(0, 344.5, ['Rune of Consistency', 'Rune of Reach', 'Rune of Vital Flame', 'Rune of Confrontation']),
  ...row(67.5, 418, [
    'Passion of Aldur', 'Breath of Aldur', 'Ire of Aldur', 'Betrayal of Aldur', "Serle's Triumph",
    "Cadigan's Epiphany", "Astrid's Creativity"
  ]),
  ...row(0, 485.5, [
    "Uhtred's Sidereus", "Kolr's Hunt", "Vorana's Carnage", "Thrud's Might", "Medved's Tending", "Katla's Gloom",
    'Masterwork Rune'
  ]),
  ...row(540, 485.5, ["Aldur's Legacy"])
]

/** Terceira sub-aba: Núcleos d'Alma. */
export const SOUL_CORE_TAB: TabSlot[] = [
  ...row(0, 0, [
    'Soul Core of Topotante', 'Soul Core of Tacati', 'Soul Core of Opiloti', 'Soul Core of Jiquani',
    'Soul Core of Zalatl', 'Soul Core of Citaqualotl', 'Soul Core of Puhuarte', 'Soul Core of Tzamoto'
  ]),
  ...row(0, 67.5, [
    'Soul Core of Xopec', 'Soul Core of Quipolatl', 'Soul Core of Ticaba', 'Soul Core of Atmohua',
    'Soul Core of Cholotl', 'Soul Core of Zantipi', 'Soul Core of Azcapa', null
  ]),
  ...row(0, 155, [
    "Atmohua's Soul Core of Retreat", "Hayoxi's Soul Core of Heatproofing", "Zalatl's Soul Core of Insulation",
    "Topotante's Soul Core of Dampening", "Cholotl's Soul Core of War", "Quipolatl's Soul Core of Flow",
    "Tzamoto's Soul Core of Ferocity", "Uromoti's Soul Core of Attenuation"
  ]),
  ...row(33.75, 222.5, [
    "Opiloti's Soul Core of Assault", "Guatelitzi's Soul Core of Endurance", "Xopec's Soul Core of Power",
    "Estazunti's Soul Core of Convalescence", "Tacati's Soul Core of Affliction", "Xipocado's Soul Core of Dominion",
    "Citaqualotl's Soul Core of Foulness"
  ]),
  ...row(33.75, 310.5, [
    "Jiquani's Soul Core of Automation", "Jiquani's Soul Core of Malediction", "Jiquani's Soul Core of Targeting",
    "Jiquani's Soul Core of Rallying", "Jiquani's Soul Core of Radiance", "Jiquani's Soul Core of Severing",
    "Jiquani's Soul Core of Rippling"
  ]),
  ...row(67.5, 378, [
    "Jiquani's Soul Core of Quaking", "Jiquani's Soul Core of Munitions", "Jiquani's Soul Core of Snares",
    "Jiquani's Soul Core of Abundance", "Jiquani's Soul Core of Squalls", "Jiquani's Soul Core of Thundering"
  ]),
  ...row(135, 465.5, [
    "Atziri's Soul Core of Devotion", "Atziri's Soul Core of Vitality", "Atziri's Soul Core of Alacrity",
    "Atziri's Soul Core of Inoculation"
  ])
]

/** Quarta sub-aba: ídolos. */
export const IDOL_TAB: TabSlot[] = [
  ...row(0, 0, ['Snake Idol', 'Primate Idol', 'Owl Idol', 'Cat Idol', 'Wolf Idol', 'Boar Idol', 'Bear Idol', 'Ox Idol']),
  ...row(67.5, 81, ['Stag Idol', 'Rabbit Idol', null, 'Panther Idol', 'Stoat Idol', 'Hawk Idol']),
  ...row(33.75, 196, [
    'Idol of Sirrius', 'Idol of Thruldana', 'Idol of Grold', 'Idol of Eeshta', 'Idol of Egrin', 'Idol of Maxarius',
    'Idol of Ralakesh'
  ]),
  ...row(33.75, 310.5, [
    'Idol of Greust', 'Idol of Yeena', null, 'Idol of Oak', 'Idol of Alira', 'Idol of Kraityn', 'Idol of Silk'
  ]),
  ...row(168.75, 425.5, ['Idol of the Sycophant', 'Idol of the Martyr', 'Idol of the Pharisee'])
]

/** Quinta sub-aba: olhares do Abismo, teses, Emergent e esculturas. */
export const SPECIAL_TAB: TabSlot[] = [
  ...row(0, 0, ["Amanamu's Gaze", "Tecrod's Gaze", "Kurgal's Gaze", "Ulaman's Gaze"]),
  ...row(0, 114.7, ["Guatelitzi's Thesis", "Citaqualotl's Thesis", "Jiquani's Thesis", "Quipolatl's Thesis"]),
  ...row(101.25, 229.6, ['Raven-Touched Shard']),
  ...row(0, 344.6, ['Emergent Vigour', 'Emergent Possibility', 'Emergent Protection', 'Emergent Instinct']),
  ...row(0, 459.2, ['Carved Cunning', 'Carved Majesty', 'Carved Mischief', 'Carved Tenacity'])
]
