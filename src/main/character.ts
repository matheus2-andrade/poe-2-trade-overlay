import { mkdir, readFile, rename, writeFile } from 'node:fs/promises'
import { dirname } from 'node:path'
import { addPiece, EMPTY_CHARACTER, pricePiece, recordValue, removePiece, type Character, type CharacterState, type Piece } from '../shared/character'

export type PieceResult = Pick<Piece, 'price' | 'problem'>

interface Options {
  file: string
  /** O preço de uma peça pelo texto dela. Pode demorar: espera a vez no limite de buscas do trade. */
  price: (text: string) => Promise<PieceResult>
  onChange: (state: CharacterState) => void
}

/** As peças do personagem, guardadas em character.json, e a fila que busca o preço delas uma de cada vez. */
export class CharacterTracker {
  private character: Character = EMPTY_CHARACTER
  private queue: number[] = []
  private running = false
  private saving: Promise<void> = Promise.resolve()
  private current: CharacterState['reading'] = null

  constructor(private readonly options: Options) {}

  get state(): CharacterState {
    return { ...this.character, reading: this.current, queue: this.queue }
  }

  get reading(): CharacterState['reading'] {
    return this.current
  }

  set reading(value: CharacterState['reading']) {
    if (value === this.current) return
    this.current = value
    this.options.onChange(this.state)
  }

  async load(): Promise<void> {
    try {
      const saved = JSON.parse(await readFile(this.options.file, 'utf8')) as Partial<Character>
      if (Array.isArray(saved.pieces)) this.character = { pieces: saved.pieces, history: Array.isArray(saved.history) ? saved.history : [] }
    } catch {
      this.character = EMPTY_CHARACTER
    }
  }

  piece(id: number): Piece | undefined {
    return this.character.pieces.find((p) => p.id === id)
  }

  /** Guarda a peça lida e põe o preço dela na fila; null se ela não serve no lugar da que seria trocada. */
  add(read: Omit<Piece, 'id' | 'readAt'>, swap?: number): Piece | null {
    const added = addPiece(this.character, read, new Date().toISOString(), swap)
    if (!added) return null
    this.change(added.character)
    if (!added.piece.price) this.enqueue([added.piece.id])
    return added.piece
  }

  remove(id: number): void {
    this.queue = this.queue.filter((q) => q !== id)
    this.change(removePiece(this.character, id))
  }

  reprice(): void {
    this.enqueue(this.character.pieces.map((p) => p.id))
  }

  private enqueue(ids: number[]): void {
    this.queue = [...this.queue, ...ids.filter((id) => !this.queue.includes(id))]
    this.options.onChange(this.state)
    void this.run()
  }

  private async run(): Promise<void> {
    if (this.running) return
    this.running = true
    while (this.queue.length) {
      const id = this.queue[0]
      const piece = this.piece(id)
      if (piece) {
        const result = await this.options.price(piece.text).catch((err): PieceResult => ({ problem: err instanceof Error ? err.message : String(err) }))
        // Uma falha de agora não apaga o preço que a peça já tinha.
        const now = this.piece(id)
        if (now) this.character = pricePiece(this.character, id, { ...result, price: result.price ?? now.price })
      }
      this.queue = this.queue.filter((q) => q !== id)
      this.change(this.queue.length ? this.character : recordValue(this.character, new Date().toISOString()))
    }
    this.running = false
  }

  private change(next: Character): void {
    this.character = next
    this.options.onChange(this.state)
    this.saving = this.saving.then(() => this.write(next)).catch((err) => console.error('Falha ao salvar o personagem', err))
  }

  private async write(next: Character): Promise<void> {
    const { file } = this.options
    await mkdir(dirname(file), { recursive: true })
    await writeFile(`${file}.tmp`, JSON.stringify(next))
    await rename(`${file}.tmp`, file)
  }
}
