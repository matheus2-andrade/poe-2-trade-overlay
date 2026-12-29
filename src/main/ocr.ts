import { join } from 'node:path'
import { createWorker, type Worker } from 'tesseract.js'
import { isGemLine } from '../shared/gems'
import type { Box, OcrLine } from '../shared/screenMatch'

/** Confiança mínima de uma linha que começa com "Habilidade:", "Reforço:" etc. */
const GEM_CONFIDENCE = 20

export interface OcrPaths {
  /** Pasta com por.traineddata.gz (vai junto com o app). */
  langPath: string
  cachePath: string
  /** No app instalado o tesseract.js fica fora do app.asar; o worker precisa desse caminho. */
  workerPath?: string
}

/** OCR em português com o modelo que vem no instalador (nada é baixado). */
export class Ocr {
  private worker: Promise<Worker> | null = null

  constructor(private readonly paths: OcrPaths) {}

  private get(): Promise<Worker> {
    if (!this.worker) {
      this.worker = createWorker('por', 1, {
        langPath: this.paths.langPath,
        cachePath: this.paths.cachePath,
        gzip: true,
        ...(this.paths.workerPath ? { workerPath: this.paths.workerPath } : {})
      }).catch((err) => {
        this.worker = null
        throw err
      })
    }
    return this.worker
  }

  /** Deixa o modelo carregado para o primeiro atalho não demorar. */
  warmUp(): void {
    void this.get().catch((err) => console.error('Falha ao carregar o OCR', err))
  }

  async read(png: Buffer, minConfidence = 40): Promise<OcrLine[]> {
    const worker = await this.get()
    const { data } = await worker.recognize(png, {}, { blocks: true })
    const lines: OcrLine[] = []
    for (const b of data.blocks ?? []) {
      for (const p of b.paragraphs) {
        for (const l of p.lines) {
          if (!l.text.trim()) continue
          const line: OcrLine = { text: l.text.trim(), bbox: l.bbox, words: l.words.map((w) => ({ text: w.text, bbox: w.bbox })) }
          // Os ícones das runas na mesma linha derrubam a confiança, mesmo com o nome da gema bem lido.
          if (l.confidence >= minConfidence || (l.confidence >= GEM_CONFIDENCE && isGemLine(line))) lines.push(line)
        }
      }
    }
    return lines
  }

  /** Lê um nome por recorte (ver choiceRows.ts); cada linha fica na posição do recorte. */
  async readNames(names: { png: Buffer; bbox: Box }[]): Promise<OcrLine[]> {
    const out: OcrLine[] = []
    for (const { png, bbox } of names) out.push({ text: (await this.read(png, 0)).map((l) => l.text).join(' '), bbox })
    return out
  }

  async stop(): Promise<void> {
    const w = this.worker
    this.worker = null
    if (w) await (await w).terminate()
  }
}

/** Caminho do worker do tesseract.js no app instalado (desempacotado do asar). */
export function unpackedWorkerPath(appPath: string): string {
  return join(appPath.replace(/app\.asar$/, 'app.asar.unpacked'), 'node_modules', 'tesseract.js', 'src', 'worker-script', 'node', 'index.js')
}
