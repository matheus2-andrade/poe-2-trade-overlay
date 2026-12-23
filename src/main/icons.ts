import { BrowserWindow } from 'electron'
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { ICON, IconMatcher, type IconTemplate } from '../shared/iconMatch'
import type { PriceEntry, PriceSnapshot } from '../shared/types'

type FetchFn = (url: string, init?: RequestInit) => Promise<Response>

/** Downloads ao mesmo tempo: poucos, para não pesar no servidor de imagens. */
const PARALLEL = 4

/** Ícone guardado: largura ÷ altura do original e o desenho reduzido (RGBA em base64). */
type Saved = [aspect: number, rgba: string]

/**
 * Ícones do poe.ninja (moedas e únicos), baixados uma vez e guardados já reduzidos.
 * Servem para reconhecer itens no baú, no inventário e no Ritual.
 */
export class IconStore {
  private readonly file: string
  private cache: Map<string, Saved> | null = null
  private running: Promise<void> | null = null
  private builtFor: PriceSnapshot | null = null
  matcher: IconMatcher<PriceEntry> | null = null

  constructor(
    private readonly dir: string,
    private readonly fetchFn: FetchFn,
    private readonly userAgent: () => string
  ) {
    this.file = join(dir, `icons-${ICON}-v2.json`)
  }

  /** Baixa o que falta para esta tabela de preços e refaz o reconhecedor. */
  sync(snap: PriceSnapshot): Promise<void> {
    if (snap === this.builtFor) return this.running ?? Promise.resolve()
    this.running ??= this.doSync(snap).finally(() => (this.running = null))
    return this.running
  }

  private async doSync(snap: PriceSnapshot): Promise<void> {
    const cache = (this.cache ??= await this.load())
    const wanted = snap.items.filter((i) => i.icon)
    // Com o que já existe o atalho funciona enquanto o resto baixa.
    if (!this.matcher) this.build(wanted, cache)

    const missing = [...new Set(wanted.map((i) => i.icon!))].filter((u) => !cache.has(u))
    let failed = 0
    if (missing.length) {
      const decoder = new BrowserWindow({ show: false, webPreferences: { sandbox: true, contextIsolation: true } })
      try {
        await decoder.loadURL('about:blank')
        const queue = [...missing]
        const work = async (): Promise<void> => {
          for (let url = queue.shift(); url; url = queue.shift()) {
            try {
              const res = await this.fetchFn(url, { headers: { 'User-Agent': this.userAgent() } })
              if (!res.ok) throw new Error(`HTTP ${res.status}`)
              cache.set(url, await decode(decoder, Buffer.from(await res.arrayBuffer())))
            } catch {
              failed++
            }
          }
        }
        await Promise.all(Array.from({ length: PARALLEL }, work))
      } finally {
        decoder.destroy()
      }
      await this.save(cache)
    }
    this.build(wanted, cache)
    // Com falhas, tenta de novo na próxima atualização de preços.
    if (failed) console.error(`${failed} de ${missing.length} ícones não baixaram`)
    this.builtFor = snap
  }

  /** Proporções dos ícones por categoria (só diagnóstico). */
  aspects(): string {
    const n = new Map<string, number>()
    for (const i of this.builtFor?.items ?? []) {
      const a = i.icon && this.cache?.get(i.icon)?.[0]
      if (a) n.set(`${i.category} ${a.toFixed(2)}`, (n.get(`${i.category} ${a.toFixed(2)}`) ?? 0) + 1)
    }
    return [...n].map(([k, v]) => `${k}: ${v}`).sort().join('\n')
  }

  private build(items: PriceEntry[], cache: Map<string, Saved>): void {
    const icons: IconTemplate<PriceEntry>[] = []
    for (const ref of items) {
      const saved = cache.get(ref.icon!)
      if (saved) icons.push({ ref, aspect: saved[0], rgba: new Uint8Array(Buffer.from(saved[1], 'base64')) })
    }
    this.matcher = icons.length ? new IconMatcher(icons) : null
  }

  private async load(): Promise<Map<string, Saved>> {
    try {
      return new Map(Object.entries(JSON.parse(await readFile(this.file, 'utf8')) as Record<string, Saved>))
    } catch {
      return new Map()
    }
  }

  private async save(cache: Map<string, Saved>): Promise<void> {
    await mkdir(this.dir, { recursive: true })
    const tmp = `${this.file}.tmp`
    await writeFile(tmp, JSON.stringify(Object.fromEntries(cache)))
    await rename(tmp, this.file)
  }
}

/** O nativeImage não abre .webp, então quem decodifica e reduz é o Chromium, numa janela escondida. */
async function decode(win: BrowserWindow, bytes: Buffer): Promise<Saved> {
  return (await win.webContents.executeJavaScript(`(async () => {
    const bytes = Uint8Array.from(atob('${bytes.toString('base64')}'), (c) => c.charCodeAt(0))
    const bmp = await createImageBitmap(new Blob([bytes]))
    const k = ${ICON} / Math.max(bmp.width, bmp.height)
    const ctx = new OffscreenCanvas(${ICON}, ${ICON}).getContext('2d')
    ctx.imageSmoothingQuality = 'high'
    const w = bmp.width * k, h = bmp.height * k
    ctx.drawImage(bmp, (${ICON} - w) / 2, (${ICON} - h) / 2, w, h)
    let s = ''
    for (const b of ctx.getImageData(0, 0, ${ICON}, ${ICON}).data) s += String.fromCharCode(b)
    return [bmp.width / bmp.height, btoa(s)]
  })()`)) as Saved
}
