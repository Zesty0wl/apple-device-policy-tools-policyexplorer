export interface TarEntry {
  path: string
  size: number
  /** Seconds since 1970. In a `git archive` this is the commit's date. */
  mtime: number
  /** Reads the contents. Call it before asking for the next entry; skip it and the contents are discarded. */
  text(): Promise<string>
}

const BLOCK = 512
const ascii = new TextDecoder('latin1')
const utf8 = new TextDecoder()
const MAX_FILE = 8 * 1024 * 1024

/** Pulls exact byte counts out of a stream, holding only the chunk being read. */
class ByteReader {
  private chunk: Uint8Array = new Uint8Array(0)
  private offset = 0
  constructor(private readonly reader: ReadableStreamDefaultReader<Uint8Array>) {}

  private async fill(): Promise<boolean> {
    while (this.offset === this.chunk.length) {
      const { done, value } = await this.reader.read()
      if (done) return false
      this.chunk = value
      this.offset = 0
    }
    return true
  }

  /** Returns null only at a clean end of the stream. */
  async read(length: number): Promise<Uint8Array | null> {
    const out = new Uint8Array(length)
    let filled = 0
    while (filled < length) {
      if (!(await this.fill())) {
        if (filled === 0) return null
        throw new Error('The archive ended early')
      }
      const part = this.chunk.subarray(this.offset, this.offset + length - filled)
      out.set(part, filled)
      filled += part.length
      this.offset += part.length
    }
    return out
  }

  async skip(length: number): Promise<void> {
    while (length > 0) {
      if (!(await this.fill())) throw new Error('The archive ended early')
      const step = Math.min(length, this.chunk.length - this.offset)
      this.offset += step
      length -= step
    }
  }
}

const field = (block: Uint8Array, start: number, length: number): string =>
  ascii.decode(block.subarray(start, start + length)).replace(/\0.*$/s, '')
const octal = (block: Uint8Array, start: number, length: number): number =>
  parseInt(field(block, start, length).trim() || '0', 8)

/** Reads the "length key=value" records of a pax header. */
export function parsePax(data: Uint8Array): Record<string, string> {
  const out: Record<string, string> = {}
  let at = 0
  while (at < data.length) {
    const space = data.indexOf(0x20, at)
    const length = space < 0 ? NaN : Number(ascii.decode(data.subarray(at, space)))
    if (!(length > 0)) break
    const record = utf8.decode(data.subarray(space + 1, at + length - 1))
    const equals = record.indexOf('=')
    out[record.slice(0, equals)] = record.slice(equals + 1)
    at += length
  }
  return out
}

/** Walks the files in an uncompressed tar stream, as made by `git archive`. */
export async function* readTar(stream: ReadableStream<Uint8Array>): AsyncGenerator<TarEntry> {
  const source = stream.getReader()
  const reader = new ByteReader(source)
  let longPath: string | undefined
  let ended = false
  try {
    for (;;) {
      const header = await reader.read(BLOCK)
      if (!header) break
      if (header.every(b => b === 0)) { ended = true; break }

      const sum = header.reduce((total, b, i) => total + (i >= 148 && i < 156 ? 32 : b), 0)
      if (sum !== octal(header, 148, 8)) throw new Error('The archive is damaged')

      const size = octal(header, 124, 12)
      const padding = (BLOCK - (size % BLOCK)) % BLOCK
      const type = String.fromCharCode(header[156]!)

      if (type === 'x' || type === 'g' || type === 'L') {
        const data = (await reader.read(size)) ?? new Uint8Array(0)
        await reader.skip(padding)
        if (type === 'x') longPath = parsePax(data).path ?? longPath
        if (type === 'L') longPath = utf8.decode(data).replace(/\0.*$/s, '')
        continue
      }

      const prefix = field(header, 345, 155)
      const path = longPath ?? (prefix ? `${prefix}/` : '') + field(header, 0, 100)
      longPath = undefined
      let consumed = false
      if (type === '0' || type === '\0') {
        yield {
          path,
          size,
          mtime: octal(header, 136, 12),
          async text() {
            if (size > MAX_FILE) throw new Error(`${path} is too large`)
            consumed = true
            return size === 0 ? '' : utf8.decode((await reader.read(size)) ?? undefined)
          },
        }
      }
      if (!consumed) await reader.skip(size)
      await reader.skip(padding)
    }
    if (!ended) throw new Error('The archive ended early')
    // Read to the end, so a damaged compressed stream is noticed.
    for (;;) if ((await source.read()).done) break
  } finally {
    await source.cancel().catch(() => {})
  }
}
